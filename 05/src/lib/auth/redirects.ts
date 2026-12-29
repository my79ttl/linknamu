import type { LoginError } from "@/lib/auth/constants";

export function redirectTo(location: string, status: 302 | 303 = 302): Response {
  return new Response(null, { status, headers: { location, "cache-control": "no-store" } });
}

export const loginFailed = (reason: LoginError) => redirectTo(`/login?error=${reason}`);
