import type { NextRequest } from "next/server";
import { authorizeUrl, githubConfig } from "@/lib/auth/github";
import { startOAuth } from "@/lib/auth/oauthCookie";
import { loginFailed, redirectTo } from "@/lib/auth/redirects";

/** GET /auth/github — GitHub 로그인 화면으로 보낸다 */
export async function GET(request: NextRequest) {
  const { origin } = request.nextUrl;
  const config = githubConfig();
  if (!config) {
    console.error("GITHUB_CLIENT_ID 또는 GITHUB_CLIENT_SECRET 환경 변수가 없습니다. .env.local을 확인하세요.");
    return loginFailed("config");
  }
  return redirectTo(authorizeUrl({ clientId: config.clientId, origin, ...(await startOAuth()) }));
}
