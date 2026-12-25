import type { NextRequest } from "next/server";
import { isValidDateString } from "@/lib/domain/dates";
import { badRequest } from "@/lib/errors";
import { handle, parse, readJson } from "@/lib/http";
import { createTodo, listTodos } from "@/lib/repo/todos";
import { statusSchema, todoCreateSchema } from "@/lib/validation";

/**
 * GET /api/todos?date=YYYY-MM-DD&weekId=&goalId=&status=todo|doing|done
 * 넷 중 하나 이상 필수, 여러 개면 AND (PRD P1 필터, 계획 B12)
 */
export function GET(request: NextRequest) {
  return handle(async () => {
    const params = request.nextUrl.searchParams;
    const date = params.get("date") ?? undefined;
    const weekId = params.get("weekId") ?? undefined;
    const goalId = params.get("goalId") ?? undefined;
    const rawStatus = params.get("status") ?? undefined;
    if (date === undefined && weekId === undefined && goalId === undefined && rawStatus === undefined) {
      throw badRequest("date, weekId, goalId, status 중 하나 이상의 쿼리가 필요합니다.");
    }
    if (date !== undefined && !isValidDateString(date)) {
      throw badRequest("date는 YYYY-MM-DD 형식이어야 합니다.");
    }
    const status = rawStatus === undefined ? undefined : statusSchema.safeParse(rawStatus);
    if (status && !status.success) {
      throw badRequest("status는 todo, doing, done 중 하나여야 합니다.");
    }
    return Response.json(await listTodos({ date, weekId, goalId, status: status?.data }));
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const input = parse(todoCreateSchema, await readJson(request));
    return Response.json(await createTodo(input), { status: 201 });
  });
}
