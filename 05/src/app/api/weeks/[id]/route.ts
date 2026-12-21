import { handle, parse, readJson } from "@/lib/http";
import { deleteWeek, getWeek, updateWeek } from "@/lib/repo/weeks";
import { weeklyPlanUpdateSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/weeks/[id]">;

export function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    return Response.json(await getWeek(id));
  });
}

export function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    const input = parse(weeklyPlanUpdateSchema, await readJson(request));
    return Response.json(await updateWeek(id, input));
  });
}

export function DELETE(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    await deleteWeek(id);
    return new Response(null, { status: 204 });
  });
}
