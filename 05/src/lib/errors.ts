export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** 400: 요청 형식이 잘못됨 (필수값 누락, 잘못된 JSON 등) */
export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);
/** 401: 로그인하지 않았거나 세션이 만료됨 */
export const unauthorized = () => new HttpError(401, "로그인이 필요합니다.");
/** 404: 경로의 id에 해당하는 항목이 없음 */
export const notFound = (what: string) => new HttpError(404, `${what}을(를) 찾을 수 없습니다.`);
/** 409: 하위 항목이 있어 삭제할 수 없음 (PRD 4.5, 전제 A7) */
export const conflict = (message: string) => new HttpError(409, message);
/** 422: 형식은 맞지만 항목 사이 규칙을 어김 (기간 밖 날짜, 없는 상위 항목 등) */
export const unprocessable = (message: string, details?: unknown) => new HttpError(422, message, details);
