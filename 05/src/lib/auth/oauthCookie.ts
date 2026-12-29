import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// GitHub에 다녀오는 동안 state(요청 위조 방지)와 PKCE verifier를 브라우저 쿠키에 둔다.
const NAME = "github_oauth";
const PATH = "/auth/github";

export async function startOAuth(): Promise<{ state: string; challenge: string }> {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  (await cookies()).set(NAME, `${state}.${verifier}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // GitHub에서 돌아오는 이동에도 쿠키가 실려야 한다
    path: PATH,
    maxAge: 600,
  });
  return { state, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

/** 쿠키를 지우고(한 번만 사용), state가 맞으면 verifier를, 아니면 null을 돌려준다. */
export async function finishOAuth(state: string | null): Promise<string | null> {
  const jar = await cookies();
  const [expected, verifier] = jar.get(NAME)?.value.split(".") ?? [];
  jar.delete({ name: NAME, path: PATH });
  if (!state || !expected || !verifier) return null;
  const [a, b] = [Buffer.from(state), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b) ? verifier : null;
}
