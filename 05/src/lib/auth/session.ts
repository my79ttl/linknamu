import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomBytes } from "node:crypto";
import type { Collection, ObjectId } from "mongodb";
import { cookies } from "next/headers";
import { cache } from "react";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { unauthorized } from "@/lib/errors";
import { getDb } from "@/lib/mongo";

export interface UserDoc {
  _id: ObjectId;
  /** GitHub의 숫자 id. username은 바뀔 수 있으므로 이 값으로 사용자를 구분한다 */
  github_id: number;
  username: string;
  avatar_url: string;
  createdAt: Date;
  updatedAt: Date;
}

interface SessionDoc {
  /** 쿠키에 담긴 토큰의 SHA-256. DB가 유출돼도 세션을 쓸 수 없도록 토큰 자체는 저장하지 않는다 */
  _id: string;
  user_id: ObjectId;
  createdAt: Date;
  expiresAt: Date;
}

const SESSION_DAYS = 30;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

async function sessions(): Promise<Collection<SessionDoc>> {
  return (await getDb()).collection<SessionDoc>("sessions");
}

async function users(): Promise<Collection<UserDoc>> {
  return (await getDb()).collection<UserDoc>("users");
}

export type GitHubProfile = Pick<UserDoc, "github_id" | "username" | "avatar_url">;

/** GitHub 프로필을 저장하고(이미 있으면 갱신) 새 세션을 시작한다. */
export async function signIn({ github_id, username, avatar_url }: GitHubProfile): Promise<void> {
  const now = new Date();
  const user = await (await users()).findOneAndUpdate(
    { github_id },
    { $set: { username, avatar_url, updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true, returnDocument: "after" },
  );
  if (!user) throw new Error("사용자를 저장하지 못했습니다.");

  await signOut(); // 이 브라우저의 이전 세션은 남기지 않는다
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await (await sessions()).insertOne({ _id: hash(token), user_id: user._id, createdAt: now, expiresAt });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** 세션을 DB와 쿠키에서 모두 지운다. */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  // 다른 사이트에서 보낸 요청에는 쿠키가 없다(SameSite=Lax). 그때 쿠키를 지우면 남이 로그아웃시킬 수 있다.
  if (!token) return;
  await (await sessions()).deleteOne({ _id: hash(token) });
  jar.delete(SESSION_COOKIE);
}

/** 지금 요청의 사용자. 로그인하지 않았거나 세션이 만료됐으면 null */
export const getCurrentUser = cache(async (): Promise<UserDoc | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // TTL 인덱스는 만료 직후 바로 지우지 않으므로 만료 시각도 직접 확인한다.
  const session = await (await sessions()).findOne({ _id: hash(token), expiresAt: { $gt: new Date() } });
  return session && (await users()).findOne({ _id: session.user_id });
});

const requestUser = new AsyncLocalStorage<UserDoc>();

/**
 * 로그인을 한 번 확인하고 fn이 끝날 때까지 그 사용자를 쓴다. 로그인하지 않았으면 401을 던진다.
 * 라우트 핸들러에서는 cache()가 동작하지 않는다. 여러 번 나눠 쓰는 도중에 세션이 끝나 일부만 저장되는 일도 막는다.
 */
export async function withUser<T>(fn: () => Promise<T>): Promise<T> {
  return requestUser.run(await requireUser(), fn);
}

export async function requireUser(): Promise<UserDoc> {
  const user = requestUser.getStore() ?? (await getCurrentUser());
  if (!user) throw unauthorized();
  return user;
}
