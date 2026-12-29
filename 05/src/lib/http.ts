import type { z } from "zod";
import { withUser } from "@/lib/auth/session";
import { badRequest, HttpError } from "@/lib/errors";

export interface ErrorBody {
  error: string;
  details?: unknown;
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw badRequest("요청 본문이 올바른 JSON이 아닙니다.");
  }
}

export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw badRequest(result.error.issues[0]?.message ?? "잘못된 요청입니다.", result.error.issues);
  }
  return result.data;
}

/** 라우트 핸들러 본문을 감싸, 로그인하지 않은 요청은 401로 막고 HttpError를 상태 코드가 있는 JSON 응답으로 바꾼다. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await withUser(fn);
  } catch (err) {
    if (err instanceof HttpError) {
      const body: ErrorBody = { error: err.message };
      if (err.details !== undefined) body.details = err.details;
      return Response.json(body, { status: err.status });
    }
    console.error(err);
    return Response.json({ error: "서버 오류가 발생했습니다." } satisfies ErrorBody, { status: 500 });
  }
}
