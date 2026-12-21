import { handle, parse, readJson } from "@/lib/http";
import { deleteGoal, getGoal, updateGoal } from "@/lib/repo/goals";
import { yearGoalUpdateSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/goals/[id]">;

export function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    return Response.json(await getGoal(id));
  });
}

export function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    const input = parse(yearGoalUpdateSchema, await readJson(request));
    return Response.json(await updateGoal(id, input));
  });
}

export function DELETE(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    await deleteGoal(id);
    return new Response(null, { status: 204 });
  });
}
