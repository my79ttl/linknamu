import { redirectTo } from "@/lib/auth/redirects";
import { signOut } from "@/lib/auth/session";

/** POST /auth/logout — 세션을 DB와 쿠키에서 지운다. 링크 미리 읽기로 로그아웃되지 않도록 GET은 받지 않는다 */
export async function POST() {
  await signOut();
  return redirectTo("/login", 303);
}
