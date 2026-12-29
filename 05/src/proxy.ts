import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/constants";

/**
 * 세션 쿠키가 없는 방문자를 로그인 화면으로 보낸다. 쿠키가 있는지만 보는 빠른 확인이고,
 * 진짜 검사는 데이터를 읽는 곳(requirePageUser, collections, handle)에서 한다.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/board/:path*", "/todos/:path*", "/weeks/:path*", "/goals/:path*"],
};
