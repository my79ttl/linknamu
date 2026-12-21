import { ObjectId } from "mongodb";
import type { TodoDoc, WeeklyPlanDoc, YearGoalDoc } from "@/lib/db";
import { calcProgress } from "@/lib/domain/progress";
import type { Todo, WeeklyPlanWithProgress, YearGoal } from "@/lib/types";

/** 경로의 id 문자열을 ObjectId로. 형식이 틀리면 null (→ 호출 쪽에서 404) */
export function parseId(id: string): ObjectId | null {
  return /^[a-f0-9]{24}$/i.test(id) ? new ObjectId(id) : null;
}

export function toGoal(doc: YearGoalDoc): YearGoal {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    year: doc.year,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toWeek(doc: WeeklyPlanDoc, counts = { done: 0, total: 0 }): WeeklyPlanWithProgress {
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
    progress: calcProgress(counts.done, counts.total),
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
  return todo;
}
