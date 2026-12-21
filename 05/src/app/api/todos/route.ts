import type { NextRequest } from "next/server";
import { isValidDateString } from "@/lib/domain/dates";
import { badRequest } from "@/lib/errors";
import { handle, parse, readJson } from "@/lib/http";
import { createTodo, listTodos } from "@/lib/repo/todos";
import { todoCreateSchema } from "@/lib/validation";

/** GET /api/todos?date=YYYY-MM-DD 또는 ?weekId= (둘 중 하나는 필수) */
export function GET(request: NextRequest) {
  return handle(async () => {
    const params = request.nextUrl.searchParams;
    const date = params.get("date") ?? undefined;
    const weekId = params.get("weekId") ?? undefined;
    if (date === undefined && weekId === undefined) {
      throw badRequest("date 또는 weekId 쿼리가 필요합니다.");
    }
    if (date !== undefined && !isValidDateString(date)) {
      throw badRequest("date는 YYYY-MM-DD 형식이어야 합니다.");
    }
    return Response.json(await listTodos({ date, weekId }));
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const input = parse(todoCreateSchema, await readJson(request));
    return Response.json(await createTodo(input), { status: 201 });
  });
}
