import { describe, expect, it, vi } from "vitest";

// connection()은 실제 Next 요청 안에서만 동작한다. 핸들러를 직접 부르는 테스트에서는 아무 일도 하지 않게 바꾼다.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
import * as goalItem from "@/app/api/goals/[id]/route";
import * as goalList from "@/app/api/goals/route";
import * as todoStatus from "@/app/api/todos/[id]/status/route";
import * as todoItem from "@/app/api/todos/[id]/route";
import * as todoList from "@/app/api/todos/route";
import * as weekItem from "@/app/api/weeks/[id]/route";
import * as weekList from "@/app/api/weeks/route";
import type { Todo, WeeklyPlanWithProgress, YearGoal } from "@/lib/types";
import { ctx, MISSING_ID, read, req, setupMemoryDb } from "./helpers";

setupMemoryDb();

// ---------- 준비 도우미 ----------

async function makeGoal(year = 2026): Promise<YearGoal> {
  const r = await read<YearGoal>(await goalList.POST(req("POST", "/api/goals", { title: "건강", year })));
  expect(r.status).toBe(201);
  return r.body;
}

async function makeWeek(goalId: string, startDate = "2026-12-21"): Promise<WeeklyPlanWithProgress> {
  const r = await read<WeeklyPlanWithProgress>(
    await weekList.POST(req("POST", "/api/weeks", { title: "주간", startDate, yearGoalId: goalId })),
  );
  expect(r.status).toBe(201);
  return r.body;
}

async function makeTodo(weekId: string, date = "2026-12-22", title = "운동"): Promise<Todo> {
  const r = await read<Todo>(await todoList.POST(req("POST", "/api/todos", { title, date, weeklyPlanId: weekId })));
  expect(r.status).toBe(201);
  return r.body;
}

async function getWeek(id: string) {
  return read<WeeklyPlanWithProgress>(await weekItem.GET(req("GET", `/api/weeks/${id}`), ctx(id)));
}

async function setStatus(id: string, status: string) {
  return read<Todo>(await todoStatus.PATCH(req("PATCH", `/api/todos/${id}/status`, { status }), ctx(id)));
}

async function todosOfWeek(weekId: string) {
  return read<Todo[]>(await todoList.GET(req("GET", `/api/todos?weekId=${weekId}`)));
}

// ---------- 1년 목표 ----------

describe("/api/goals", () => {
  it("creates and lists goals", async () => {
    const goal = await makeGoal();
    expect(goal).toMatchObject({ title: "건강", year: 2026 });
    const list = await read<YearGoal[]>(await goalList.GET());
    expect(list.body.map((g) => g.id)).toEqual([goal.id]);
  });

  it("returns 400 for invalid input or broken JSON", async () => {
    const r = await read(await goalList.POST(req("POST", "/api/goals", { title: " ", year: 2026 })));
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("제목은 필수입니다.");
    expect((await goalList.POST(req("POST", "/api/goals", "{not json"))).status).toBe(400);
  });

  it("returns 404 for malformed or unknown ids", async () => {
    expect((await goalItem.GET(req("GET", "/api/goals/x"), ctx("x"))).status).toBe(404);
    expect((await goalItem.GET(req("GET", "/"), ctx(MISSING_ID))).status).toBe(404);
  });

  it("blocks a year change that would strand linked weeks (422)", async () => {
    const goal = await makeGoal(2026);
    await makeWeek(goal.id, "2026-12-21");
    const r = await read(await goalItem.PATCH(req("PATCH", "/", { year: 2027 }), ctx(goal.id)));
    expect(r.status).toBe(422);
    const ok = await read(await goalItem.PATCH(req("PATCH", "/", { title: "체력" }), ctx(goal.id)));
    expect(ok.status).toBe(200);
    expect(ok.body.title).toBe("체력");
  });

  it("AC5: refuses to delete a goal with weeks (409), deletes otherwise (204)", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    expect((await goalItem.DELETE(req("DELETE", "/"), ctx(goal.id))).status).toBe(409);

    await weekItem.DELETE(req("DELETE", "/"), ctx(week.id));
    expect((await goalItem.DELETE(req("DELETE", "/"), ctx(goal.id))).status).toBe(204);
    expect((await goalItem.GET(req("GET", "/"), ctx(goal.id))).status).toBe(404);
  });
});

// ---------- 주간 계획 ----------

describe("/api/weeks", () => {
  it("computes endDate = startDate + 6 and starts at 0% (AC6)", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id, "2026-12-28");
    expect(week).toMatchObject({ startDate: "2026-12-28", endDate: "2027-01-03", progress: 0, totalCount: 0 });
  });

  it("validates the parent goal (400 missing, 422 unknown or wrong year)", async () => {
    const goal = await makeGoal(2026);
    const post = (body: object) => weekList.POST(req("POST", "/api/weeks", { title: "주간", ...body }));
    expect((await post({ startDate: "2026-12-21" })).status).toBe(400);
    expect((await post({ startDate: "2026-12-21", yearGoalId: MISSING_ID })).status).toBe(422);
    expect((await post({ startDate: "2027-01-04", yearGoalId: goal.id })).status).toBe(422);
  });

  it("filters by goalId (AC11)", async () => {
    const a = await makeGoal();
    const b = await makeGoal();
    const weekA = await makeWeek(a.id);
    await makeWeek(b.id);
    const r = await read<WeeklyPlanWithProgress[]>(await weekList.GET(req("GET", `/api/weeks?goalId=${a.id}`)));
    expect(r.body.map((w) => w.id)).toEqual([weekA.id]);
  });

  it("moving the range shifts every linked todo by the same offset", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id, "2026-12-21");
    const other = await makeWeek(goal.id, "2026-12-21");
    const a = await makeTodo(week.id, "2026-12-21", "A");
    const b = await makeTodo(week.id, "2026-12-27", "B");
    const untouched = await makeTodo(other.id, "2026-12-22", "C");
    await setStatus(b.id, "done");

    const ok = await read(await weekItem.PATCH(req("PATCH", "/", { startDate: "2026-12-28" }), ctx(week.id)));
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ startDate: "2026-12-28", endDate: "2027-01-03", totalCount: 2, doneCount: 1 });
    expect((await todosOfWeek(week.id)).body).toMatchObject([
      { id: a.id, date: "2026-12-28", status: "todo" },
      { id: b.id, date: "2027-01-03", status: "done" },
    ]);
    expect((await todosOfWeek(other.id)).body).toMatchObject([{ id: untouched.id, date: "2026-12-22" }]);
  });

  it("a rejected range change leaves todos alone; a title change keeps dates", async () => {
    const goal = await makeGoal(2026);
    const week = await makeWeek(goal.id, "2026-12-21");
    await makeTodo(week.id, "2026-12-23");
    const patch = (body: object) => weekItem.PATCH(req("PATCH", "/", body), ctx(week.id));

    expect((await patch({ startDate: "2027-01-04" })).status).toBe(422);
    expect((await patch({ title: "새 제목", startDate: "2026-12-21" })).status).toBe(200);
    expect((await todosOfWeek(week.id)).body).toMatchObject([{ date: "2026-12-23" }]);
  });

  it("DELETE ?moveTo= moves every todo to that week, then deletes", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id, "2026-12-21");
    const target = await makeWeek(goal.id, "2026-12-07"); // 앞선 주도 고를 수 있다
    const a = await makeTodo(week.id, "2026-12-22", "A");
    const b = await makeTodo(week.id, "2026-12-27", "B");
    await setStatus(b.id, "done");

    const res = await weekItem.DELETE(req("DELETE", `/?moveTo=${target.id}`), ctx(week.id));
    expect(res.status).toBe(204);
    expect((await getWeek(week.id)).status).toBe(404);
    expect((await getWeek(target.id)).body).toMatchObject({ totalCount: 2, doneCount: 1 });
    expect((await todosOfWeek(target.id)).body).toMatchObject([
      { id: a.id, date: "2026-12-08", status: "todo" },
      { id: b.id, date: "2026-12-13", status: "done" },
    ]);
  });

  it("DELETE with a bad moveTo changes nothing (400 malformed, 422 self or unknown)", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    await makeTodo(week.id);
    const del = async (moveTo: string) =>
      (await weekItem.DELETE(req("DELETE", `/?moveTo=${moveTo}`), ctx(week.id))).status;
    expect(await del("x")).toBe(400);
    expect(await del(week.id)).toBe(422);
    expect(await del(MISSING_ID)).toBe(422);
    expect((await getWeek(week.id)).body.totalCount).toBe(1);
  });

  it("AC5: refuses to delete a week with todos when moveTo is missing (409)", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    const todo = await makeTodo(week.id);
    expect((await weekItem.DELETE(req("DELETE", "/"), ctx(week.id))).status).toBe(409);

    await todoItem.DELETE(req("DELETE", "/"), ctx(todo.id));
    expect((await weekItem.DELETE(req("DELETE", "/"), ctx(week.id))).status).toBe(204);
  });
});

// ---------- 할 일 ----------

describe("/api/todos", () => {
  it.each(["title", "date", "weeklyPlanId"])("AC1: missing %s → 400 and nothing saved", async (key) => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    const body: Record<string, string> = { title: "운동", date: "2026-12-22", weeklyPlanId: week.id };
    delete body[key];
    expect((await todoList.POST(req("POST", "/api/todos", body))).status).toBe(400);
    expect((await todosOfWeek(week.id)).body).toEqual([]);
  });

  it("AC2: new todos start as todo with statusChangedAt set", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    const todo = await makeTodo(week.id);
    expect(todo.status).toBe("todo");
    expect(Date.parse(todo.statusChangedAt)).not.toBeNaN();
  });

  it("AC3: statusChangedAt moves forward only when status actually changes", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    const todo = await makeTodo(week.id);
    await new Promise((r) => setTimeout(r, 10));

    const doing = await setStatus(todo.id, "doing");
    expect(doing.status).toBe(200);
    expect(doing.body.status).toBe("doing");
    expect(Date.parse(doing.body.statusChangedAt)).toBeGreaterThan(Date.parse(todo.statusChangedAt));

    await new Promise((r) => setTimeout(r, 10));
    const same = await setStatus(todo.id, "doing");
    expect(same.body.statusChangedAt).toBe(doing.body.statusChangedAt);

    // 일반 PATCH로 상태를 바꿔도 같은 규칙
    const viaPatch = await read<Todo>(await todoItem.PATCH(req("PATCH", "/", { status: "done" }), ctx(todo.id)));
    expect(Date.parse(viaPatch.body.statusChangedAt)).toBeGreaterThan(Date.parse(doing.body.statusChangedAt));
  });

  it("rejects unknown status (400) and unknown todo (404)", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    const todo = await makeTodo(week.id);
    expect((await setStatus(todo.id, "blocked")).status).toBe(400);
    expect((await setStatus(MISSING_ID, "done")).status).toBe(404);
  });

  it("AC4: date outside the week range → 422 on create and update", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id, "2026-12-21"); // ~ 12-27
    const create = await todoList.POST(
      req("POST", "/api/todos", { title: "운동", date: "2026-12-28", weeklyPlanId: week.id }),
    );
    expect(create.status).toBe(422);

    const todo = await makeTodo(week.id, "2026-12-27");
    expect((await todoItem.PATCH(req("PATCH", "/", { date: "2026-12-28" }), ctx(todo.id))).status).toBe(422);

    // 날짜는 그대로 두고 다른 주로 옮기는 경우도 검사
    const nextWeek = await makeWeek(goal.id, "2026-12-28");
    expect((await todoItem.PATCH(req("PATCH", "/", { weeklyPlanId: nextWeek.id }), ctx(todo.id))).status).toBe(422);
    const moved = await todoItem.PATCH(
      req("PATCH", "/", { weeklyPlanId: nextWeek.id, date: "2026-12-28" }),
      ctx(todo.id),
    );
    expect(moved.status).toBe(200);
  });

  it("returns 422 when the week does not exist", async () => {
    const r = await todoList.POST(req("POST", "/api/todos", { title: "운동", date: "2026-12-22", weeklyPlanId: MISSING_ID }));
    expect(r.status).toBe(422);
  });

  it("lists by date and requires a valid query", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    const mon = await makeTodo(week.id, "2026-12-21");
    await makeTodo(week.id, "2026-12-22");
    const r = await read<Todo[]>(await todoList.GET(req("GET", "/api/todos?date=2026-12-21")));
    expect(r.body.map((t) => t.id)).toEqual([mon.id]);
    expect((await todoList.GET(req("GET", "/api/todos"))).status).toBe(400);
    expect((await todoList.GET(req("GET", "/api/todos?date=2026-13-01"))).status).toBe(400);
  });

  it("deletes once (204), then 404", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id);
    const todo = await makeTodo(week.id);
    expect((await todoItem.DELETE(req("DELETE", "/"), ctx(todo.id))).status).toBe(204);
    expect((await todoItem.DELETE(req("DELETE", "/"), ctx(todo.id))).status).toBe(404);
  });
});

// ---------- 주간 진행률 (PRD 4.6) ----------

describe("weekly progress", () => {
  it("AC6: follows create / status change / delete / move between weeks", async () => {
    const goal = await makeGoal();
    const week = await makeWeek(goal.id, "2026-12-21");
    const other = await makeWeek(goal.id, "2026-12-28");
    const [a, b, c] = [await makeTodo(week.id), await makeTodo(week.id), await makeTodo(week.id)];

    await setStatus(a.id, "done");
    expect((await getWeek(week.id)).body).toMatchObject({ doneCount: 1, totalCount: 3, progress: 33 });

    await todoItem.DELETE(req("DELETE", "/"), ctx(b.id));
    expect((await getWeek(week.id)).body.progress).toBe(50);

    // c를 다음 주로 옮기면 두 주의 진행률이 함께 바뀐다
    await todoItem.PATCH(req("PATCH", "/", { weeklyPlanId: other.id, date: "2026-12-29" }), ctx(c.id));
    expect((await getWeek(week.id)).body.progress).toBe(100);
    expect((await getWeek(other.id)).body).toMatchObject({ doneCount: 0, totalCount: 1, progress: 0 });

    // 목록 API도 같은 값
    const list = await read<WeeklyPlanWithProgress[]>(await weekList.GET(req("GET", `/api/weeks?goalId=${goal.id}`)));
    expect(list.body.map((w) => w.progress)).toEqual([100, 0]);
  });
});
