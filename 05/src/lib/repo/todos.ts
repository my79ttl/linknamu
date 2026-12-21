import { ObjectId, type Filter } from "mongodb";
import { collections, type TodoDoc } from "@/lib/db";
import { notFound, unprocessable } from "@/lib/errors";
import { parseId, toTodo } from "@/lib/repo/mappers";
import type { Status, Todo } from "@/lib/types";
import { checkTodoDateInWeek, type TodoCreateInput, type TodoUpdateInput } from "@/lib/validation";

const WHAT = "할 일";

/** 주간 계획이 존재하고 날짜가 그 기간 안인지 확인 (PRD 4.5) */
async function assertWeekAccepts(weeklyPlanId: ObjectId, date: string): Promise<void> {
  const { weeks } = await collections();
  const week = await weeks.findOne({ _id: weeklyPlanId });
  if (!week) throw unprocessable("연결할 주간 계획이 없습니다.");
  const error = checkTodoDateInWeek(date, week);
  if (error) throw unprocessable(error);
}

export async function listTodos(filter: { date?: string; weekId?: string }): Promise<Todo[]> {
  const { todos } = await collections();
  const query: Filter<TodoDoc> = {};
  if (filter.date !== undefined) query.date = filter.date;
  if (filter.weekId !== undefined) {
    const weekId = parseId(filter.weekId);
    if (!weekId) return [];
    query.weeklyPlanId = weekId;
  }
  const docs = await todos.find(query).sort({ date: 1, createdAt: 1 }).toArray();
  return docs.map(toTodo);
}

export async function getTodo(id: string): Promise<Todo> {
  const _id = parseId(id);
  const { todos } = await collections();
  const doc = _id && (await todos.findOne({ _id }));
  if (!doc) throw notFound(WHAT);
  return toTodo(doc);
}

export async function createTodo(input: TodoCreateInput): Promise<Todo> {
  const weeklyPlanId = new ObjectId(input.weeklyPlanId);
  await assertWeekAccepts(weeklyPlanId, input.date);

  const { todos } = await collections();
  const now = new Date();
  const doc: TodoDoc = {
    _id: new ObjectId(),
    title: input.title,
    date: input.date,
    weeklyPlanId,
    status: "todo", // PRD 4.2: 생성 시 기본값
    statusChangedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  if (input.description) doc.description = input.description;
  await todos.insertOne(doc);
  return toTodo(doc);
}

export async function updateTodo(id: string, input: TodoUpdateInput): Promise<Todo> {
  const _id = parseId(id);
  const { todos } = await collections();
  const current = _id && (await todos.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  const weeklyPlanId = input.weeklyPlanId ? new ObjectId(input.weeklyPlanId) : current.weeklyPlanId;
  const date = input.date ?? current.date;
  if (input.weeklyPlanId !== undefined || input.date !== undefined) {
    await assertWeekAccepts(weeklyPlanId, date);
  }

  const now = new Date();
  const set: Partial<TodoDoc> = { date, weeklyPlanId, updatedAt: now };
  if (input.title !== undefined) set.title = input.title;
  if (input.description !== undefined) set.description = input.description;
  if (input.status !== undefined && input.status !== current.status) {
    set.status = input.status;
    set.statusChangedAt = now; // PRD 4.2: 상태가 실제로 바뀔 때만 기록
  }

  const doc = await todos.findOneAndUpdate({ _id: current._id }, { $set: set }, { returnDocument: "after" });
  if (!doc) throw notFound(WHAT);
  return toTodo(doc);
}

export function updateTodoStatus(id: string, status: Status): Promise<Todo> {
  return updateTodo(id, { status });
}

export async function deleteTodo(id: string): Promise<void> {
  const _id = parseId(id);
  const { todos } = await collections();
  const result = _id && (await todos.deleteOne({ _id }));
  if (!result || result.deletedCount === 0) throw notFound(WHAT);
}
