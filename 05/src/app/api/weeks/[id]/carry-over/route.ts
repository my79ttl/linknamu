import { handle, parse, readJson } from "@/lib/http";
import { carryOverUnfinished } from "@/lib/repo/weeks";
import { carryOverSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/weeks/[id]/carry-over">;

/** POST /api/weeks/[id]/carry-over { targetWeekId } → { moved, items } (PRD P1: 미완료 할 일 이월, items는 실행 취소용 이전 값) */
export function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { targetWeekId } = parse(carryOverSchema, await readJson(request));
    return Response.json(await carryOverUnfinished(id, targetWeekId));
  });
}
