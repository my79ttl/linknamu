import { handle, parse, readJson } from "@/lib/http";
import { updateTodoStatus } from "@/lib/repo/todos";
import { todoStatusSchema } from "@/lib/validation";

/** PATCH /api/todos/[id]/status — 보드 드래그 앤 드롭 전용 (PRD 4.3) */
export function PATCH(request: Request, ctx: RouteContext<"/api/todos/[id]/status">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { status } = parse(todoStatusSchema, await readJson(request));
    return Response.json(await updateTodoStatus(id, status));
  });
}
