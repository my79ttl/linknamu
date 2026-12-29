import type { NextRequest } from "next/server";
import { handle, parse, readJson } from "@/lib/http";
import { deleteWeek, getWeek, updateWeek } from "@/lib/repo/weeks";
import { weekDeleteSchema, weeklyPlanUpdateSchema } from "@/lib/validation";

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

/** DELETE /api/weeks/[id]?moveTo= — 할 일이 있으면 moveTo 주로 옮긴 뒤 삭제 */
export function DELETE(request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { moveTo } = parse(weekDeleteSchema, {
      moveTo: request.nextUrl.searchParams.get("moveTo") ?? undefined,
    });
    await deleteWeek(id, moveTo);
    return new Response(null, { status: 204 });
  });
}
