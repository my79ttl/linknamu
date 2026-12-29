import { z } from "zod";
import type { GitHubProfile } from "@/lib/auth/session";

// 주소는 E2E 테스트의 가짜 GitHub 서버나 GitHub Enterprise를 쓸 때만 바꾼다.
const webUrl = () => process.env.GITHUB_WEB_URL || "https://github.com";
const apiUrl = () => process.env.GITHUB_API_URL || "https://api.github.com";

const TIMEOUT_MS = 10_000;

interface GitHubConfig {
  clientId: string;
  clientSecret: string;
}

/** 환경 변수가 하나라도 비어 있으면 null */
export function githubConfig(): GitHubConfig | null {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

const callbackUrl = (origin: string) => `${origin}/auth/github/callback`;

/** 공개 프로필만 읽으므로 scope를 요청하지 않는다. */
export function authorizeUrl(p: { clientId: string; origin: string; state: string; challenge: string }): string {
  const query = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: callbackUrl(p.origin),
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
  });
  return `${webUrl()}/login/oauth/authorize?${query}`;
}

const tokenSchema = z.object({ access_token: z.string().min(1) });
const profileSchema = z.object({ id: z.number().int(), login: z.string().min(1), avatar_url: z.url() });

async function fetchJson(url: string, init: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`GitHub 응답 ${res.status}: ${new URL(url).pathname}`);
  return res.json();
}

/** 인가 코드를 토큰으로 바꿔 프로필을 읽는다. 토큰은 여기서만 쓰고 저장하지 않는다. */
export async function fetchProfile(
  config: GitHubConfig,
  p: { origin: string; code: string; verifier: string },
): Promise<GitHubProfile> {
  // GitHub는 잘못된 code에도 200과 { error }를 줄 수 있어 본문을 검사한다.
  const { access_token } = tokenSchema.parse(
    await fetchJson(`${webUrl()}/login/oauth/access_token`, {
      method: "POST",
      headers: { accept: "application/json" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: p.code,
        redirect_uri: callbackUrl(p.origin),
        code_verifier: p.verifier,
      }),
    }),
  );
  const profile = profileSchema.parse(
    await fetchJson(`${apiUrl()}/user`, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${access_token}`,
        "user-agent": "todo-app",
      },
    }),
  );
  return { github_id: profile.id, username: profile.login, avatar_url: profile.avatar_url };
}
