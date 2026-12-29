export const SESSION_COOKIE = "session";

/** 로그인에 실패했을 때 /login?error= 로 넘기는 이유와 화면 문구 */
export const LOGIN_ERRORS = {
  config: "서버에 GitHub 로그인이 설정되지 않았습니다. README의 GitHub OAuth App 설정을 확인하세요.",
  denied: "GitHub 로그인을 취소했습니다.",
  state: "로그인 요청이 만료되었거나 올바르지 않습니다. 다시 시도해 주세요.",
  github: "GitHub 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
} as const;

export type LoginError = keyof typeof LOGIN_ERRORS;
