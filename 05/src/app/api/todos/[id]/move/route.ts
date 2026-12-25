import { handle, parse, readJson } from "@/lib/http";
import { moveTodo } from "@/lib/repo/todos";
import { todoMoveSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/todos/[id]/move">;

/**
 * PATCH /api/todos/[id]/move { status, orderedIds } (보드 드래그 앤 드롭)
 * orderedIds: 놓은 뒤 대상 컬럼의 전체 순서. 상태 변경과 순서 변경을 함께 저장한다.
 */
export function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    const input = parse(todoMoveSchema, await readJson(request));
    return Response.json(await moveTodo(id, input));
  });
}
