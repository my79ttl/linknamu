import type { NextRequest } from "next/server";
import { fetchProfile, githubConfig } from "@/lib/auth/github";
import { finishOAuth } from "@/lib/auth/oauthCookie";
import { loginFailed, redirectTo } from "@/lib/auth/redirects";
import { signIn } from "@/lib/auth/session";

/** GET /auth/github/callback?code=&state= — GitHub에서 돌아오는 곳. 사용자를 저장하고 세션을 시작한다 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const verifier = await finishOAuth(searchParams.get("state"));
  if (!verifier) return loginFailed("state");
  if (searchParams.get("error") === "access_denied") return loginFailed("denied");

  const config = githubConfig();
  if (!config) return loginFailed("config");
  const code = searchParams.get("code");
  if (!code) return loginFailed("github");

  try {
    await signIn(await fetchProfile(config, { origin, code, verifier }));
  } catch (err) {
    console.error(err);
    return loginFailed("github");
  }
  return redirectTo("/board");
}
