import { describe, expect, it, vi } from "vitest";

// connection()은 실제 Next 요청 안에서만 동작한다. 핸들러를 직접 부르는 테스트에서는 아무 일도 하지 않게 바꾼다.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
import * as goalItem from "@/app/api/goals/[id]/route";
import * as goalList from "@/app/api/goals/route";
import * as todoMove from "@/app/api/todos/[id]/move/route";
import * as todoItem from "@/app/api/todos/[id]/route";
import * as todoStatus from "@/app/api/todos/[id]/status/route";
import * as todoList from "@/app/api/todos/route";
import type { CarryOverResult, Todo, WeeklyPlanWithProgress, YearGoalWithProgress } from "@/lib/types";
import * as carryOver from "@/app/api/weeks/[id]/carry-over/route";
import * as carryOverUndo from "@/app/api/weeks/[id]/carry-over/undo/route";
import * as weekItem from "@/app/api/weeks/[id]/route";
import * as weekList from "@/app/api/weeks/route";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { ctx, MISSING_ID, read, req, setupMemoryDb } from "./helpers";

setupMemoryDb();

// ---------- 준비 도우미 ----------

async function makeGoal(year = 2026, title = "건강"): Promise<YearGoalWithProgress> {
  const r = await read<YearGoalWithProgress>(await goalList.POST(req("POST", "/api/goals", { title, year })));
  expect(r.status).toBe(201);
  return r.body;
}

async function makeWeek(goalId: string, startDate = "2026-12-21"): Promise<WeeklyPlanWithProgress> {
  const r = await read<WeeklyPlanWithProgress>(
    await weekList.POST(req("POST", "/api/weeks", { title: `주간 ${startDate}`, startDate, yearGoalId: goalId })),
  );
  expect(r.status).toBe(201);
  return r.body;
}

async function makeTodo(weekId: string, date = "2026-12-22", title = "운동"): Promise<Todo> {
  const r = await read<Todo>(await todoList.POST(req("POST", "/api/todos", { title, date, weeklyPlanId: weekId })));
  expect(r.status).toBe(201);
  return r.body;
}

async function setStatus(id: string, status: string) {
  const r = await read<Todo>(await todoStatus.PATCH(req("PATCH", `/api/todos/${id}/status`, { status }), ctx(id)));
  expect(r.status).toBe(200);
  return r.body;
}

async function getGoal(id: string) {
  return (await read<YearGoalWithProgress>(await goalItem.GET(req("GET", "/"), ctx(id)))).body;
}

// ---------- 1년 목표 진행률 (계획 B1–B3) ----------

describe("goal progress", () => {
  it("AC-P1-1: sums done and todos over linked weeks (1/1 and 0/9 → 10)", async () => {
    const goal = await makeGoal(2026);
    const a = await makeWeek(goal.id, "2026-12-07");
    const b = await makeWeek(goal.id, "2026-12-14");
    await setStatus((await makeTodo(a.id, "2026-12-08")).id, "done");
    for (let i = 0; i < 9; i++) await makeTodo(b.id, "2026-12-15");

    const expected = { weekCount: 2, doneCount: 1, totalCount: 10, progress: 10 };
    expect(await getGoal(goal.id)).toMatchObject(expected);
    const list = await read<YearGoalWithProgress[]>(await goalList.GET());
    expect(list.body.find((g) => g.id === goal.id)).toMatchObject(expected);
  });

  it("AC-P1-2: 0 without weeks, 0 with only empty weeks", async () => {
    const none = await makeGoal(2026, "빈 목표");
    expect(none).toMatchObject({ weekCount: 0, doneCount: 0, totalCount: 0, progress: 0 });
    expect(await getGoal(none.id)).toMatchObject({ weekCount: 0, doneCount: 0, totalCount: 0, progress: 0 });

    const empty = await makeGoal(2026, "빈 주");
    await makeWeek(empty.id, "2026-12-21");
    await makeWeek(empty.id, "2026-12-28");
    expect(await getGoal(empty.id)).toMatchObject({ weekCount: 2, totalCount: 0, progress: 0 });
  });

  it("AC-P1-17: adding an empty week keeps 100", async () => {
    const goal = await makeGoal(2026);
    const week = await makeWeek(goal.id, "2026-12-14");
    for (const t of [await makeTodo(week.id, "2026-12-15"), await makeTodo(week.id, "2026-12-16")]) {
      await setStatus(t.id, "done");
    }
    expect(await getGoal(goal.id)).toMatchObject({ weekCount: 1, progress: 100 });

    await makeWeek(goal.id, "2026-12-21");
    expect(await getGoal(goal.id)).toMatchObject({ weekCount: 2, doneCount: 2, totalCount: 2, progress: 100 });
  });

  it("keeps each goal's weeks separate in the list", async () => {
    const g1 = await makeGoal(2026, "하나");
    const g2 = await makeGoal(2026, "둘");
    const w1 = await makeWeek(g1.id, "2026-12-21");
    await makeWeek(g2.id, "2026-12-21");
    await setStatus((await makeTodo(w1.id)).id, "done");

    const list = await read<YearGoalWithProgress[]>(await goalList.GET());
    const byId = new Map(list.body.map((g) => [g.id, g]));
    expect(byId.get(g1.id)).toMatchObject({ weekCount: 1, progress: 100 });
    expect(byId.get(g2.id)).toMatchObject({ weekCount: 1, progress: 0 });
  });
});

// ---------- 필터 (계획 B11–B12) ----------

describe("todo filters", () => {
  async function list(query: string) {
    return read<Todo[]>(await todoList.GET(req("GET", `/api/todos?${query}`)));
  }
  const ids = (todos: Todo[]) => todos.map((t) => t.id).sort();

  async function seed() {
    const g1 = await makeGoal(2026, "하나");
    const g2 = await makeGoal(2026, "둘");
    const w1 = await makeWeek(g1.id, "2026-12-14");
    const w2 = await makeWeek(g1.id, "2026-12-21");
    const w3 = await makeWeek(g2.id, "2026-12-21");
    const a = await makeTodo(w1.id, "2026-12-15", "a");
    const b = await makeTodo(w2.id, "2026-12-22", "b");
    const c = await makeTodo(w3.id, "2026-12-22", "c");
    await setStatus(a.id, "done");
    await setStatus(c.id, "done");
    return { g1, g2, w1, w2, w3, a, b, c };
  }

  it("AC-P1-4: status, goal, and their combination (AND)", async () => {
    const { g1, g2, w1, w3, a, b, c } = await seed();

    expect(ids((await list("status=done")).body)).toEqual(ids([a, c]));
    expect(ids((await list(`goalId=${g1.id}`)).body)).toEqual(ids([a, b]));
    expect(ids((await list(`goalId=${g1.id}&status=done`)).body)).toEqual([a.id]);
    expect(ids((await list(`weekId=${w3.id}&status=done`)).body)).toEqual([c.id]);
    expect(ids((await list(`goalId=${g1.id}&weekId=${w1.id}`)).body)).toEqual([a.id]);
    // 주간과 목표가 맞지 않으면 빈 결과
    expect((await list(`goalId=${g2.id}&weekId=${w1.id}`)).body).toEqual([]);
    expect((await list(`status=todo&date=2026-12-22`)).body.map((t) => t.id)).toEqual([b.id]);
  });

  it("returns empty for a goal without weeks and for malformed ids", async () => {
    await seed();
    const lonely = await makeGoal(2026, "외톨이");
    expect((await list(`goalId=${lonely.id}`)).body).toEqual([]);
    expect((await list("goalId=nope")).body).toEqual([]);
  });

  it("AC-P1-5: invalid status → 400, no query → 400", async () => {
    const bad = await list("status=foo");
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ error: "status는 todo, doing, done 중 하나여야 합니다." });
    expect((await todoList.GET(req("GET", "/api/todos"))).status).toBe(400);
  });
});

// ---------- 미완료 할 일 이월 (계획 B4–B7) ----------

describe("carry over unfinished todos", () => {
  async function carry(sourceId: string, body: unknown) {
    return read<CarryOverResult>(
      await carryOver.POST(req("POST", `/api/weeks/${sourceId}/carry-over`, body), ctx(sourceId)),
    );
  }
  async function undo(sourceId: string, body: unknown) {
    return read<{ restored: number }>(
      await carryOverUndo.POST(req("POST", `/api/weeks/${sourceId}/carry-over/undo`, body), ctx(sourceId)),
    );
  }
  async function week(id: string) {
    return (await read<WeeklyPlanWithProgress>(await weekItem.GET(req("GET", "/"), ctx(id)))).body;
  }
  async function todosOf(weekId: string) {
    return (await read<Todo[]>(await todoList.GET(req("GET", `/api/todos?weekId=${weekId}`)))).body;
  }
  async function rawTodo(id: string) {
    const db = await getDb();
    return db.collection("todos").findOne({ _id: new ObjectId(id) });
  }

  it("AC-P1-8/9: moves todo and doing (keeping status and time), records the source week, leaves done behind", async () => {
    const goal = await makeGoal(2026);
    const source = await makeWeek(goal.id, "2026-12-21");
    const target = await makeWeek(goal.id, "2026-12-28");
    await makeTodo(target.id, "2026-12-29", "이미 있던 일");
    const t = await makeTodo(source.id, "2026-12-23", "todo");
    const d = await setStatus((await makeTodo(source.id, "2026-12-24", "doing")).id, "doing");
    const done = await setStatus((await makeTodo(source.id, "2026-12-25", "done")).id, "done");

    const r = await carry(source.id, { targetWeekId: target.id });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      moved: 2,
      items: [
        { id: t.id, date: "2026-12-23", order: t.order },
        { id: d.id, date: "2026-12-24", order: d.order },
      ],
    });

    const moved = await todosOf(target.id);
    const byId = new Map(moved.map((x) => [x.id, x]));
    expect(byId.get(t.id)).toMatchObject({
      date: "2026-12-30",
      status: "todo",
      statusChangedAt: t.statusChangedAt,
      carriedFromWeekIds: [source.id],
    });
    expect(byId.get(d.id)).toMatchObject({
      date: "2026-12-31",
      status: "doing",
      statusChangedAt: d.statusChangedAt,
      carriedFromWeekIds: [source.id],
    });
    const left = await todosOf(source.id);
    expect(left.map((x) => x.id)).toEqual([done.id]);
    expect(left[0].carriedFromWeekIds).toBeUndefined();

    // AC-P1-9: 원래 주 "완료 1 / 계획 3 (이월 2)" = 33%, 대상 주 0/3 (이월해 들어온 할 일은 이월 수에 넣지 않음)
    expect(await week(source.id)).toMatchObject({ doneCount: 1, totalCount: 1, carriedCount: 2, progress: 33 });
    expect(await week(target.id)).toMatchObject({ doneCount: 0, totalCount: 3, carriedCount: 0, progress: 0 });

    // 다시 하면 옮길 것이 없다
    expect((await carry(source.id, { targetWeekId: target.id })).body).toEqual({ moved: 0, items: [] });
  });

  it("returns order null for todos saved before P1 (no order)", async () => {
    const goal = await makeGoal(2026);
    const source = await makeWeek(goal.id, "2026-12-21");
    const target = await makeWeek(goal.id, "2026-12-28");
    const legacy = await makeTodo(source.id, "2026-12-22");
    const db = await getDb();
    await db.collection("todos").updateOne({ _id: new ObjectId(legacy.id) }, { $unset: { order: "" } });

    expect((await carry(source.id, { targetWeekId: target.id })).body).toEqual({
      moved: 1,
      items: [{ id: legacy.id, date: "2026-12-22", order: null }],
    });
  });

  it("keeps dates inside a target week that crosses the year and belongs to another goal", async () => {
    const g2026 = await makeGoal(2026);
    const g2027 = await makeGoal(2027);
    const source = await makeWeek(g2026.id, "2026-12-28");
    const target = await makeWeek(g2027.id, "2027-01-07"); // 목요일 시작
    const t = await makeTodo(source.id, "2027-01-03");

    expect((await carry(source.id, { targetWeekId: target.id })).body).toMatchObject({ moved: 1 });
    expect((await todosOf(target.id))[0]).toMatchObject({ id: t.id, date: "2027-01-13" });
  });

  it("AC-P1-10: 422 for same or unknown target, 404 for unknown source, 400 for bad body", async () => {
    const goal = await makeGoal(2026);
    const source = await makeWeek(goal.id, "2026-12-21");
    await makeTodo(source.id);

    const same = await carry(source.id, { targetWeekId: source.id });
    expect(same.status).toBe(422);
    expect(same.body).toMatchObject({ error: "같은 주간 계획으로는 이월할 수 없습니다." });
    expect((await carry(source.id, { targetWeekId: MISSING_ID })).status).toBe(422);
    expect((await carry(MISSING_ID, { targetWeekId: source.id })).status).toBe(404);
    expect((await carry("nope", { targetWeekId: source.id })).status).toBe(404);
    expect((await carry(source.id, {})).status).toBe(400);

    // "다음" 주로만: 앞선 주, 겹치는 주 → 422
    const earlier = await makeWeek(goal.id, "2026-12-14");
    const overlap = await makeWeek(goal.id, "2026-12-27");
    for (const target of [earlier, overlap]) {
      const r = await carry(source.id, { targetWeekId: target.id });
      expect(r.status).toBe(422);
      expect(r.body).toMatchObject({ error: "이 주가 끝난 뒤 시작하는 주간 계획으로만 이월할 수 있습니다." });
    }
    expect((await carry(source.id, { targetWeekId: "x" })).status).toBe(400);

    // 실패한 요청은 아무것도 옮기지 않았다
    expect(await todosOf(source.id)).toHaveLength(1);
  });

  it("AC-P1-22: a todo carried A → B → C counts as carried 1 in A and in B, and once in the goal", async () => {
    const goal = await makeGoal(2026);
    const a = await makeWeek(goal.id, "2026-12-07");
    const b = await makeWeek(goal.id, "2026-12-14");
    const c = await makeWeek(goal.id, "2026-12-21");
    const t = await makeTodo(a.id, "2026-12-08");
    await setStatus((await makeTodo(a.id, "2026-12-09")).id, "done");

    await carry(a.id, { targetWeekId: b.id });
    await carry(b.id, { targetWeekId: c.id });

    expect((await todosOf(c.id))[0]).toMatchObject({ id: t.id, date: "2026-12-22", carriedFromWeekIds: [a.id, b.id] });
    expect(await week(a.id)).toMatchObject({ doneCount: 1, totalCount: 1, carriedCount: 1, progress: 50 });
    expect(await week(b.id)).toMatchObject({ doneCount: 0, totalCount: 0, carriedCount: 1, progress: 0 });
    expect(await week(c.id)).toMatchObject({ doneCount: 0, totalCount: 1, carriedCount: 0, progress: 0 });
    // 목표 진행률은 현재 속한 주에서만 센다: 1 / 2
    expect(await getGoal(goal.id)).toMatchObject({ doneCount: 1, totalCount: 2, progress: 50 });

    // 목록 조회도 같은 수
    const list = await read<WeeklyPlanWithProgress[]>(await weekList.GET(req("GET", `/api/weeks?goalId=${goal.id}`)));
    expect(list.body.map((w) => w.carriedCount)).toEqual([1, 1, 0]);
  });

  it("a carried todo moved back to its original week by the edit form counts there once, not as carried", async () => {
    const goal = await makeGoal(2026);
    const a = await makeWeek(goal.id, "2026-12-14");
    const b = await makeWeek(goal.id, "2026-12-21");
    const t = await makeTodo(a.id, "2026-12-15");
    await carry(a.id, { targetWeekId: b.id });
    expect(await week(a.id)).toMatchObject({ totalCount: 0, carriedCount: 1 });

    await todoItem.PATCH(req("PATCH", "/", { weeklyPlanId: a.id, date: "2026-12-16" }), ctx(t.id));
    expect(await week(a.id)).toMatchObject({ totalCount: 1, carriedCount: 0, progress: 0 });
    expect(await week(b.id)).toMatchObject({ totalCount: 0, carriedCount: 0 });
  });

  it("changing the week in the edit form is not recorded as a carry over", async () => {
    const goal = await makeGoal(2026);
    const a = await makeWeek(goal.id, "2026-12-14");
    const b = await makeWeek(goal.id, "2026-12-21");
    const c = await makeWeek(goal.id, "2026-12-28");
    const plain = await makeTodo(a.id, "2026-12-15");
    const r = await read<Todo>(
      await todoItem.PATCH(req("PATCH", "/", { weeklyPlanId: b.id, date: "2026-12-22" }), ctx(plain.id)),
    );
    expect(r.status).toBe(200);
    expect(r.body.carriedFromWeekIds).toBeUndefined();
    expect(await week(a.id)).toMatchObject({ totalCount: 0, carriedCount: 0 });

    // 이미 이월 기록이 있는 할 일을 폼으로 옮겨도 기록은 그대로
    await carry(b.id, { targetWeekId: c.id });
    const edited = await read<Todo>(
      await todoItem.PATCH(req("PATCH", "/", { weeklyPlanId: a.id, date: "2026-12-16" }), ctx(plain.id)),
    );
    expect(edited.body.carriedFromWeekIds).toEqual([b.id]);
    expect(await week(b.id)).toMatchObject({ totalCount: 0, carriedCount: 1 });
  });

  it("AC-P1-20: undo restores week, date, and order and removes the carry record", async () => {
    const goal = await makeGoal(2026);
    const source = await makeWeek(goal.id, "2026-12-21");
    const target = await makeWeek(goal.id, "2026-12-28");
    const t = await makeTodo(source.id, "2026-12-23", "todo");
    const d = await setStatus((await makeTodo(source.id, "2026-12-24", "doing")).id, "doing");
    const legacy = await makeTodo(source.id, "2026-12-22", "옛것");
    const db = await getDb();
    await db.collection("todos").updateOne({ _id: new ObjectId(legacy.id) }, { $unset: { order: "" } });
    const before = await todosOf(source.id);

    const carried = await carry(source.id, { targetWeekId: target.id });
    expect(carried.body.moved).toBe(3);
    const r = await undo(source.id, { targetWeekId: target.id, items: carried.body.items });
    expect(r).toEqual({ status: 200, body: { restored: 3 } });

    const after = await todosOf(source.id);
    const strip = (x: Todo) => ({ id: x.id, weeklyPlanId: x.weeklyPlanId, date: x.date, order: x.order, status: x.status });
    expect(after.map(strip)).toEqual(before.map(strip));
    expect(after.every((x) => x.carriedFromWeekIds === undefined)).toBe(true);
    expect(after.find((x) => x.id === d.id)).toMatchObject({ status: "doing", statusChangedAt: d.statusChangedAt });
    expect(await rawTodo(legacy.id)).not.toHaveProperty("order");
    expect(await rawTodo(t.id)).not.toHaveProperty("carriedFromWeekIds");
    expect(await todosOf(target.id)).toEqual([]);
    expect(await week(source.id)).toMatchObject({ totalCount: 3, carriedCount: 0 });

    // 두 번 눌러도 더 되돌릴 것이 없다
    expect((await undo(source.id, { targetWeekId: target.id, items: carried.body.items })).body).toEqual({ restored: 0 });
  });

  it("undo pops only the last record of a todo carried twice", async () => {
    const goal = await makeGoal(2026);
    const a = await makeWeek(goal.id, "2026-12-07");
    const b = await makeWeek(goal.id, "2026-12-14");
    const c = await makeWeek(goal.id, "2026-12-21");
    const t = await makeTodo(a.id, "2026-12-08");
    await carry(a.id, { targetWeekId: b.id });
    const second = await carry(b.id, { targetWeekId: c.id });

    // A 주를 원래 주로 보내면 마지막 기록(B)과 맞지 않아 건너뛴다
    expect((await undo(a.id, { targetWeekId: c.id, items: [{ id: t.id, date: "2026-12-08", order: null }] })).body).toEqual({
      restored: 0,
    });
    expect((await undo(b.id, { targetWeekId: c.id, items: second.body.items })).body).toEqual({ restored: 1 });
    expect((await todosOf(b.id))[0]).toMatchObject({ id: t.id, date: "2026-12-15", carriedFromWeekIds: [a.id] });
  });

  it("AC-P1-21: undo skips deleted or moved todos; dates outside the source week → 422; bad body → 400", async () => {
    const goal = await makeGoal(2026);
    const source = await makeWeek(goal.id, "2026-12-21");
    const target = await makeWeek(goal.id, "2026-12-28");
    const other = await makeWeek(goal.id, "2026-12-14");
    const [x, y, z] = [
      await makeTodo(source.id, "2026-12-22", "x"),
      await makeTodo(source.id, "2026-12-23", "y"),
      await makeTodo(source.id, "2026-12-24", "z"),
    ];
    const carried = await carry(source.id, { targetWeekId: target.id });
    const { items } = carried.body;

    // 기간 밖 날짜가 하나라도 있으면 422, 아무것도 되돌리지 않는다
    const outside = await undo(source.id, {
      targetWeekId: target.id,
      items: [items[0], { ...items[1], date: "2026-12-28" }],
    });
    expect(outside.status).toBe(422);
    expect(outside.body).toMatchObject({ details: { todoIds: [y.id] } });
    expect(await todosOf(target.id)).toHaveLength(3);

    // 형식 오류 → 400, 없는 원래 주 → 404
    expect((await undo(source.id, { targetWeekId: "x", items })).status).toBe(400);
    expect((await undo(source.id, { targetWeekId: target.id, items: [{ ...items[0], id: "nope" }] })).status).toBe(400);
    expect((await undo(source.id, { targetWeekId: target.id, items: [{ ...items[0], date: "2026-13-01" }] })).status).toBe(400);
    expect((await undo(source.id, { targetWeekId: target.id })).status).toBe(400);
    expect((await undo(MISSING_ID, { targetWeekId: target.id, items })).status).toBe(404);

    // x는 지우고, y는 폼으로 다른 주에 옮긴 뒤 실행 취소 → z만 돌아온다
    await todoItem.DELETE(req("DELETE", "/"), ctx(x.id));
    await todoItem.PATCH(req("PATCH", "/", { weeklyPlanId: other.id, date: "2026-12-15" }), ctx(y.id));
    const r = await undo(source.id, { targetWeekId: target.id, items });
    expect(r).toEqual({ status: 200, body: { restored: 1 } });
    expect((await todosOf(source.id)).map((t) => t.id)).toEqual([z.id]);
    expect((await todosOf(other.id)).map((t) => t.id)).toEqual([y.id]);
  });
});

// ---------- 같은 컬럼 순서 변경 (계획 B8–B10) ----------

describe("board order", () => {
  async function move(id: string, body: unknown) {
    return read<Todo>(await todoMove.PATCH(req("PATCH", `/api/todos/${id}/move`, body), ctx(id)));
  }
  async function column(date: string, status: string) {
    const r = await read<Todo[]>(await todoList.GET(req("GET", `/api/todos?date=${date}&status=${status}`)));
    return r.body.map((t) => t.title);
  }
  async function seed() {
    const goal = await makeGoal(2026);
    const week = await makeWeek(goal.id, "2026-12-21");
    const [a, b, c] = [
      await makeTodo(week.id, "2026-12-22", "A"),
      await makeTodo(week.id, "2026-12-22", "B"),
      await makeTodo(week.id, "2026-12-22", "C"),
    ];
    return { week, a, b, c };
  }

  it("new todos go to the bottom of their column", async () => {
    await seed();
    expect(await column("2026-12-22", "todo")).toEqual(["A", "B", "C"]);
  });

  it("reorders within a column without touching status time (AC-P1-12 server side)", async () => {
    const { a, b, c } = await seed();
    const r = await move(c.id, { status: "todo", orderedIds: [c.id, a.id, b.id] });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "todo", statusChangedAt: c.statusChangedAt });
    expect(await column("2026-12-22", "todo")).toEqual(["C", "A", "B"]);
  });

  it("moves into another column at a position and records the status change (AC-P1-13 server side)", async () => {
    const { a, b, c } = await seed();
    await move(a.id, { status: "done", orderedIds: [a.id] });
    await move(b.id, { status: "done", orderedIds: [a.id, b.id] });

    const r = await move(c.id, { status: "done", orderedIds: [a.id, c.id, b.id] });
    expect(r.body.status).toBe("done");
    expect(Date.parse(r.body.statusChangedAt)).toBeGreaterThanOrEqual(Date.parse(c.statusChangedAt));
    expect(await column("2026-12-22", "done")).toEqual(["A", "C", "B"]);
    expect(await column("2026-12-22", "todo")).toEqual([]);
  });

  it("a status change elsewhere puts the todo at the bottom of its new column", async () => {
    const { a, b, c } = await seed();
    await move(a.id, { status: "doing", orderedIds: [a.id] });
    await move(b.id, { status: "doing", orderedIds: [b.id, a.id] });
    await setStatus(c.id, "doing");
    expect(await column("2026-12-22", "doing")).toEqual(["B", "A", "C"]);
    // 날짜를 바꿔도 새 날짜 칸의 맨 아래
    await todoItem.PATCH(req("PATCH", "/", { date: "2026-12-23" }), ctx(b.id));
    expect(await column("2026-12-22", "doing")).toEqual(["A", "C"]);
  });

  it("AC-P1-15: other dates → 422, missing self / duplicates / bad status → 400, unknown → 404", async () => {
    const { week, a, b } = await seed();
    const other = await makeTodo(week.id, "2026-12-23", "다른 날");

    const stranger = await move(a.id, { status: "todo", orderedIds: [a.id, other.id] });
    expect(stranger.status).toBe(422);
    expect(stranger.body).toMatchObject({ details: { todoIds: [other.id] } });

    expect((await move(a.id, { status: "todo", orderedIds: [b.id] })).status).toBe(400);
    expect((await move(a.id, { status: "todo", orderedIds: [a.id, a.id] })).status).toBe(400);
    expect((await move(a.id, { status: "todo", orderedIds: [] })).status).toBe(400);
    expect((await move(a.id, { status: "nope", orderedIds: [a.id] })).status).toBe(400);
    expect((await move(MISSING_ID, { status: "todo", orderedIds: [MISSING_ID] })).status).toBe(404);

    // 실패한 요청은 순서를 바꾸지 않았다
    expect(await column("2026-12-22", "todo")).toEqual(["A", "B", "C"]);
  });

  it("does not renumber ids that are in another column on the server (stale screen)", async () => {
    const { a, b, c } = await seed();
    await move(a.id, { status: "done", orderedIds: [a.id] });
    // 화면이 낡아 todo 컬럼 목록에 이미 done인 a가 섞여 왔다
    const r = await move(c.id, { status: "todo", orderedIds: [a.id, c.id, b.id] });
    expect(r.status).toBe(200);
    expect(await column("2026-12-22", "todo")).toEqual(["C", "B"]);
    const db = await getDb();
    const doc = await db.collection("todos").findOne({ _id: new ObjectId(a.id) });
    expect(doc).toMatchObject({ status: "done", order: 0 }); // done 컬럼에서 매긴 값 그대로
  });

  it("skips ids that were deleted meanwhile", async () => {
    const { a, b, c } = await seed();
    await todoItem.DELETE(req("DELETE", "/"), ctx(b.id));
    const r = await move(c.id, { status: "todo", orderedIds: [c.id, b.id, a.id] });
    expect(r.status).toBe(200);
    expect(await column("2026-12-22", "todo")).toEqual(["C", "A"]);
  });

  it("AC-P1-16: todos saved before P1 (no order) show in creation order and can be reordered", async () => {
    const { week } = await seed();
    const db = await getDb();
    const base = Date.UTC(2026, 11, 20);
    const owner = (await db.collection("weeklyPlans").findOne({ _id: new ObjectId(week.id) }))!.user_id;
    const legacy = ["옛1", "옛2"].map((title, i) => ({
      _id: new ObjectId(),
      user_id: owner,
      title,
      date: "2026-12-24",
      weeklyPlanId: new ObjectId(week.id),
      status: "todo" as const,
      statusChangedAt: new Date(base + i),
      createdAt: new Date(base + i),
      updatedAt: new Date(base + i),
    }));
    await db.collection("todos").insertMany(legacy);
    const fresh = await makeTodo(week.id, "2026-12-24", "새것");

    expect(await column("2026-12-24", "todo")).toEqual(["옛1", "옛2", "새것"]);
    const [old1, old2] = legacy.map((t) => t._id.toHexString());
    await move(old2, { status: "todo", orderedIds: [fresh.id, old2, old1] });
    expect(await column("2026-12-24", "todo")).toEqual(["새것", "옛2", "옛1"]);
  });
});
