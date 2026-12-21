import { describe, expect, it } from "vitest";
import {
  checkTodoDateInWeek,
  checkWeekInGoalYear,
  findTodosOutsideWeek,
  todoCreateSchema,
  todoStatusSchema,
  todoUpdateSchema,
  weeklyPlanCreateSchema,
  yearGoalCreateSchema,
} from "@/lib/validation";

const WEEK_ID = "a".repeat(24);
const GOAL_ID = "b".repeat(24);

describe("todoCreateSchema (PRD 4.1)", () => {
  const valid = { title: "운동하기", date: "2026-12-22", weeklyPlanId: WEEK_ID };

  it("accepts a minimal todo and trims the title", () => {
    const r = todoCreateSchema.safeParse({ ...valid, title: "  운동하기  " });
    expect(r.success).toBe(true);
    expect(r.data?.title).toBe("운동하기");
  });

  it("accepts an optional description", () => {
    expect(todoCreateSchema.safeParse({ ...valid, description: "30분" }).success).toBe(true);
  });

  it.each(["title", "date", "weeklyPlanId"] as const)("requires %s", (key) => {
    const input: Record<string, unknown> = { ...valid };
    delete input[key];
    expect(todoCreateSchema.safeParse(input).success).toBe(false);
  });

  it("rejects a whitespace-only title", () => {
    expect(todoCreateSchema.safeParse({ ...valid, title: "   " }).success).toBe(false);
  });

  it("rejects an impossible date", () => {
    expect(todoCreateSchema.safeParse({ ...valid, date: "2026-02-30" }).success).toBe(false);
  });

  it("rejects a malformed id", () => {
    expect(todoCreateSchema.safeParse({ ...valid, weeklyPlanId: "123" }).success).toBe(false);
  });

  it("does not accept status on create (기본값 todo는 서버가 정함, PRD 4.2)", () => {
    const r = todoCreateSchema.safeParse({ ...valid, status: "done" });
    expect(r.success).toBe(true);
    expect(r.data).not.toHaveProperty("status");
  });
});

describe("todoUpdateSchema", () => {
  it("allows a partial update", () => {
    expect(todoUpdateSchema.safeParse({ title: "새 제목" }).success).toBe(true);
  });

  it("rejects an empty update", () => {
    expect(todoUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("validates status values", () => {
    expect(todoUpdateSchema.safeParse({ status: "doing" }).success).toBe(true);
    expect(todoUpdateSchema.safeParse({ status: "blocked" }).success).toBe(false);
  });
});

describe("todoStatusSchema (PRD 4.2)", () => {
  it.each(["todo", "doing", "done"])("accepts %s", (status) => {
    expect(todoStatusSchema.safeParse({ status }).success).toBe(true);
  });

  it("rejects other values", () => {
    expect(todoStatusSchema.safeParse({ status: "DONE" }).success).toBe(false);
  });
});

describe("weeklyPlanCreateSchema", () => {
  it("requires a goal and a valid start date", () => {
    expect(
      weeklyPlanCreateSchema.safeParse({ title: "1주차", startDate: "2026-12-21", yearGoalId: GOAL_ID }).success,
    ).toBe(true);
    expect(weeklyPlanCreateSchema.safeParse({ title: "1주차", startDate: "2026-12-21" }).success).toBe(false);
  });
});

describe("yearGoalCreateSchema", () => {
  it("requires an integer year", () => {
    expect(yearGoalCreateSchema.safeParse({ title: "건강", year: 2026 }).success).toBe(true);
    expect(yearGoalCreateSchema.safeParse({ title: "건강", year: 2026.5 }).success).toBe(false);
    expect(yearGoalCreateSchema.safeParse({ title: "건강" }).success).toBe(false);
  });
});

describe("cross-entity rules", () => {
  const week = { startDate: "2026-12-21", endDate: "2026-12-27" };

  it("todo date must be inside its week (PRD 4.5)", () => {
    expect(checkTodoDateInWeek("2026-12-21", week)).toBeNull();
    expect(checkTodoDateInWeek("2026-12-27", week)).toBeNull();
    expect(checkTodoDateInWeek("2026-12-28", week)).toMatch(/2026-12-21/);
  });

  it("week start year must match the goal year (전제 A6)", () => {
    expect(checkWeekInGoalYear("2026-12-28", 2026)).toBeNull(); // 끝은 2027년이어도 됨
    expect(checkWeekInGoalYear("2027-01-04", 2026)).not.toBeNull();
  });

  it("finds todos left outside a changed week range", () => {
    const todos = [{ date: "2026-12-21" }, { date: "2026-12-27" }, { date: "2026-12-28" }];
    // 기간을 12-22 ~ 12-28 로 옮기면 12-21 할 일만 벗어난다
    expect(findTodosOutsideWeek(todos, "2026-12-22")).toEqual([{ date: "2026-12-21" }]);
    expect(findTodosOutsideWeek(todos, "2026-12-21")).toEqual([{ date: "2026-12-28" }]);
  });
});
