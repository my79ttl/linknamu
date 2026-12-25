import { ObjectId } from "mongodb";
import type { TodoDoc, WeeklyPlanDoc, YearGoalDoc } from "@/lib/db";
import { calcGoalProgress, calcProgress } from "@/lib/domain/progress";
import type { Todo, WeeklyPlanWithProgress, YearGoalWithProgress } from "@/lib/types";

/** 경로의 id 문자열을 ObjectId로. 형식이 틀리면 null (→ 호출 쪽에서 404) */
export function parseId(id: string): ObjectId | null {
  return /^[a-f0-9]{24}$/i.test(id) ? new ObjectId(id) : null;
}

/** weeks: 이 목표에 연결된 주간 계획별 done / 전체 할 일 수 (이월해 나간 수는 넣지 않음, 계획 B1) */
export function toGoal(doc: YearGoalDoc, weeks: ReadonlyArray<{ done: number; total: number }> = []): YearGoalWithProgress {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    year: doc.year,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    weekCount: weeks.length,
    doneCount: weeks.reduce((sum, w) => sum + w.done, 0),
    totalCount: weeks.reduce((sum, w) => sum + w.total, 0),
    progress: calcGoalProgress(weeks),
  };
}

/** counts.carried: 이 주에서 이월해 나간 할 일 수. 진행률 분모에 넣는다 (계획 B4) */
export function toWeek(doc: WeeklyPlanDoc, counts = { done: 0, total: 0, carried: 0 }): WeeklyPlanWithProgress {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    startDate: doc.startDate,
    endDate: doc.endDate,
    yearGoalId: doc.yearGoalId.toHexString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    doneCount: counts.done,
    totalCount: counts.total,
    carriedCount: counts.carried,
    progress: calcProgress(counts.done, counts.total + counts.carried),
  };
}

export function toTodo(doc: TodoDoc): Todo {
  const todo: Todo = {
    id: doc._id.toHexString(),
    title: doc.title,
    date: doc.date,
    weeklyPlanId: doc.weeklyPlanId.toHexString(),
    status: doc.status,
    statusChangedAt: doc.statusChangedAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
  if (doc.description) todo.description = doc.description;
  if (doc.order !== undefined) todo.order = doc.order;
  if (doc.carriedFromWeekIds?.length) todo.carriedFromWeekIds = doc.carriedFromWeekIds.map((w) => w.toHexString());
  return todo;
}
