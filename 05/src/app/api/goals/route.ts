import { connection } from "next/server";
import { handle, parse, readJson } from "@/lib/http";
import { createGoal, listGoals } from "@/lib/repo/goals";
import { yearGoalCreateSchema } from "@/lib/validation";

export function GET() {
  return handle(async () => {
    await connection(); // 요청 객체를 쓰지 않으므로 빌드 때 미리 렌더링되지 않게 명시한다.
    return Response.json(await listGoals());
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const input = parse(yearGoalCreateSchema, await readJson(request));
    return Response.json(await createGoal(input), { status: 201 });
  });
}
