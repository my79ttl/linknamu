import { ObjectId, type AnyBulkWriteOperation, type Filter } from "mongodb";
import { collections, type TodoDoc } from "@/lib/db";
import { badRequest, notFound, unprocessable } from "@/lib/errors";
import { parseId, toTodo } from "@/lib/repo/mappers";
import type { Status, Todo } from "@/lib/types";
import { checkTodoDateInWeek, type TodoCreateInput, type TodoMoveInput, type TodoUpdateInput } from "@/lib/validation";

const WHAT = "할 일";

/** 주간 계획이 존재하고 날짜가 그 기간 안인지 확인 (PRD 4.5) */
async function assertWeekAccepts(weeklyPlanId: ObjectId, date: string): Promise<void> {
  const { weeks } = await collections();
  const week = await weeks.findOne({ _id: weeklyPlanId });
  if (!week) throw unprocessable("연결할 주간 계획이 없습니다.");
  const error = checkTodoDateInWeek(date, week);
  if (error) throw unprocessable(error);
}

export interface TodoFilter {
  date?: string;
  weekId?: string;
  status?: Status;
  goalId?: string;
}

/**
 * 조건은 모두 AND (계획 B12). goalId는 그 목표에 연결된 주간 계획들로 바꿔 찾고,
 * weekId와 함께 오면 둘 다 맞는 주만 남는다. 형식이 틀린 id는 맞는 항목이 없으므로 빈 목록.
 * 정렬: 날짜 → 보드 순서(order, 없으면 앞) → 생성 시각 (계획 B10)
 */
export async function listTodos(filter: TodoFilter): Promise<Todo[]> {
  const { todos, weeks } = await collections();
  const query: Filter<TodoDoc> = {};
  if (filter.date !== undefined) query.date = filter.date;
  if (filter.status !== undefined) query.status = filter.status;

  let weekIds: ObjectId[] | undefined;
  if (filter.weekId !== undefined) {
    const weekId = parseId(filter.weekId);
    if (!weekId) return [];
    weekIds = [weekId];
  }
  if (filter.goalId !== undefined) {
    const goalId = parseId(filter.goalId);
    if (!goalId) return [];
    const ofGoal = await weeks.find({ yearGoalId: goalId }, { projection: { _id: 1 } }).toArray();
    const ids = ofGoal.map((w) => w._id);
    weekIds = weekIds ? weekIds.filter((id) => ids.some((g) => g.equals(id))) : ids;
  }
  if (weekIds !== undefined) {
    if (weekIds.length === 0) return [];
    query.weeklyPlanId = weekIds.length === 1 ? weekIds[0] : { $in: weekIds };
  }

  const docs = await todos.find(query).sort({ date: 1, order: 1, createdAt: 1, _id: 1 }).toArray();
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
    order: now.getTime(), // 보드 컬럼 맨 아래 (계획 B10)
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
  // 보드의 다른 칸(날짜 또는 상태)으로 가면 그 칸 맨 아래에 놓는다 (계획 B10)
  if (set.status !== undefined || date !== current.date) set.order = now.getTime();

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

/**
 * 보드에서 카드를 놓았을 때: 상태를 정하고 대상 컬럼(같은 날짜 + 같은 상태) 순서를 0..n-1로 다시 매긴다
 * (PRD P1 같은 컬럼 순서 변경, 계획 B8–B9). 다른 컬럼으로 옮기는 경우도 이 함수 하나로 처리한다.
 * orderedIds 중 이미 지워진 할 일은 건너뛴다 (다른 탭에서 지운 경우).
 */
export async function moveTodo(id: string, input: TodoMoveInput): Promise<Todo> {
  const _id = parseId(id);
  const { todos } = await collections();
  const current = _id && (await todos.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  const ids = input.orderedIds.map((x) => new ObjectId(x));
  if (!ids.some((x) => x.equals(current._id))) throw badRequest("orderedIds에 옮기는 할 일이 없습니다.");

  const others = await todos.find({ _id: { $in: ids } }, { projection: { date: 1 } }).toArray();
  const strangers = others.filter((t) => t.date !== current.date);
  if (strangers.length > 0) {
    throw unprocessable("같은 날짜의 할 일끼리만 순서를 바꿀 수 있습니다.", {
      todoIds: strangers.map((t) => t._id.toHexString()),
    });
  }

  const now = new Date();
  const ops: AnyBulkWriteOperation<TodoDoc>[] = ids.map((x, order) => {
    if (!x.equals(current._id)) {
      // 서버에서 대상 컬럼(같은 날짜 + 같은 상태)에 있는 할 일만 다시 매긴다.
      // 화면이 낡아 다른 컬럼의 할 일이 섞여 와도 그 할 일의 자리를 건드리지 않는다.
      return {
        updateOne: { filter: { _id: x, date: current.date, status: input.status }, update: { $set: { order } } },
      };
    }
    const set: Partial<TodoDoc> = { order, updatedAt: now };
    if (input.status !== current.status) {
      set.status = input.status;
      set.statusChangedAt = now; // PRD 4.2
    }
    return { updateOne: { filter: { _id: x }, update: { $set: set } } };
  });
  await todos.bulkWrite(ops, { ordered: false });
  return getTodo(id);
}
