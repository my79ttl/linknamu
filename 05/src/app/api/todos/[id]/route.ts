import { handle, parse, readJson } from "@/lib/http";
import { deleteTodo, getTodo, updateTodo } from "@/lib/repo/todos";
import { todoUpdateSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/todos/[id]">;

export function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    return Response.json(await getTodo(id));
  });
}

export function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    const input = parse(todoUpdateSchema, await readJson(request));
    return Response.json(await updateTodo(id, input));
  });
}

export function DELETE(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    await deleteTodo(id);
    return new Response(null, { status: 204 });
  });
}
