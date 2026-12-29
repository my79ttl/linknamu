import { MongoMemoryServer } from "mongodb-memory-server";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { signIn } from "@/lib/auth/session";
import { closeDb, getDb } from "@/lib/db";
import { cookieJar } from "./cookieJar";

/** 테스트 파일마다 메모리 MongoDB를 띄우고, 테스트마다 데이터를 비운다. 각 테스트는 tester로 로그인한 상태에서 시작한다. */
export function setupMemoryDb(): void {
  let mongod: MongoMemoryServer;

  beforeAll(async () => {
    // Windows에서는 첫 실행 때 바이너리 검사로 기동이 느릴 수 있어 기본 10초보다 넉넉히 준다.
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
    process.env.MONGODB_URI = mongod.getUri();
    process.env.MONGODB_DB = "test";
  }, 180_000); // 첫 실행 때 mongod 바이너리를 내려받는다

  beforeEach(() => signInAs("tester"));

  afterEach(async () => {
    const db = await getDb();
    await Promise.all(["yearGoals", "weeklyPlans", "todos", "users", "sessions"].map((c) => db.collection(c).deleteMany({})));
  });

  afterAll(async () => {
    await closeDb();
    await mongod?.stop();
  });
}

let nextGitHubId = 1;

/** 새 사용자를 만들고 새 브라우저에서 로그인한 상태로 바꾼다. 이전 사용자의 세션은 DB에 남는다. */
export async function signInAs(username: string): Promise<void> {
  cookieJar.clear();
  await signIn({ github_id: nextGitHubId++, username, avatar_url: `https://example.com/${username}.png` });
}

export function req(method: string, path: string, body?: unknown): NextRequest {
  return new NextRequest(new URL(path, "http://localhost"), {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

export function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}

/** 응답 상태와 JSON 본문 (204면 body는 null) */
export async function read<T = LooseBody>(res: Response): Promise<{ status: number; body: T }> {
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** 오류 응답({ error, details }) 등 형태를 따로 지정하지 않을 때의 본문 */
type LooseBody = { error?: string; details?: unknown; [key: string]: unknown };

export const MISSING_ID = "0".repeat(24);
