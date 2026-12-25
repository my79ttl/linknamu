import { handle, parse, readJson } from "@/lib/http";
import { undoCarryOver } from "@/lib/repo/weeks";
import { carryOverUndoSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/weeks/[id]/carry-over/undo">;

/** POST /api/weeks/[id]/carry-over/undo { targetWeekId, items } → { restored } (계획 B14: 이월 실행 취소) */
export function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    return Response.json(await undoCarryOver(id, parse(carryOverUndoSchema, await readJson(request))));
  });
}
