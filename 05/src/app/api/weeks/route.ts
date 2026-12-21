import type { NextRequest } from "next/server";
import { handle, parse, readJson } from "@/lib/http";
import { createWeek, listWeeks } from "@/lib/repo/weeks";
import { weeklyPlanCreateSchema } from "@/lib/validation";

/** GET /api/weeks?goalId= — 진행률 포함 */
export function GET(request: NextRequest) {
  return handle(async () => {
    const goalId = request.nextUrl.searchParams.get("goalId") ?? undefined;
    return Response.json(await listWeeks({ goalId }));
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const input = parse(weeklyPlanCreateSchema, await readJson(request));
    return Response.json(await createWeek(input), { status: 201 });
  });
}
