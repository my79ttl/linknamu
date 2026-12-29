import { ObjectId, type AnyBulkWriteOperation } from "mongodb";
import { collections, type TodoDoc, type WeeklyPlanDoc } from "@/lib/db";
import { carryOverDate } from "@/lib/domain/carryOver";
import { weekEndDate } from "@/lib/domain/dates";
import { conflict, notFound, unprocessable } from "@/lib/errors";
import { parseId, toWeek } from "@/lib/repo/mappers";
import type { CarryOverResult, WeeklyPlanWithProgress } from "@/lib/types";
import {
  checkTodoDateInWeek,
  checkWeekInGoalYear,
  type CarryOverUndoInput,
  type WeeklyPlanCreateInput,
  type WeeklyPlanUpdateInput,
} from "@/lib/validation";

const WHAT = "주간 계획";

export interface WeekCounts {
  done: number;
  /** 지금 이 주에 있는 할 일 수 */
  total: number;
  /** 이 주에서 다른 주로 이월해 나간 할 일 수 (계획 B4) */
  carried: number;
}

/**
 * 주간 계획별 done / 전체 / 이월해 나간 할 일 수. 진행률은 저장하지 않고 조회 때 계산한다 (전제 A8).
 * 주 수와 관계없이 집계 2번 (현재 할 일, 이월 기록).
 */
export async function countTodos(weekIds: ObjectId[]): Promise<Map<string, WeekCounts>> {
  const { todos } = await collections();
  const [rows, carriedRows] = await Promise.all([
    todos
      .aggregate<{ _id: ObjectId; done: number; total: number }>([
        { $match: { weeklyPlanId: { $in: weekIds } } },
        {
          $group: {
            _id: "$weeklyPlanId",
            total: { $sum: 1 },
            done: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } },
          },
        },
      ])
      .toArray(),
    // 이월 수 = 기록에 그 주가 있고 지금은 그 주에 없는 할 일 수. 같은 주를 두 번 떠났어도 한 번만 센다.
    todos
      .aggregate<{ _id: ObjectId; carried: number }>([
        { $match: { carriedFromWeekIds: { $in: weekIds } } },
        { $unwind: "$carriedFromWeekIds" },
        {
          $match: {
            carriedFromWeekIds: { $in: weekIds },
            $expr: { $ne: ["$carriedFromWeekIds", "$weeklyPlanId"] },
          },
        },
        { $group: { _id: "$carriedFromWeekIds", ids: { $addToSet: "$_id" } } },
        { $project: { carried: { $size: "$ids" } } },
      ])
      .toArray(),
  ]);

  const counts = new Map<string, WeekCounts>();
  const entry = (id: ObjectId) => {
    const key = id.toHexString();
    let c = counts.get(key);
    if (!c) counts.set(key, (c = { done: 0, total: 0, carried: 0 }));
    return c;
  };
  for (const r of rows) Object.assign(entry(r._id), { done: r.done, total: r.total });
  for (const r of carriedRows) entry(r._id).carried = r.carried;
  return counts;
}

async function withProgress(docs: WeeklyPlanDoc[]): Promise<WeeklyPlanWithProgress[]> {
  const counts = await countTodos(docs.map((d) => d._id));
  return docs.map((d) => toWeek(d, counts.get(d._id.toHexString())));
}

/** 상위 목표가 존재하고 시작일이 그 목표 연도 안인지 확인 */
async function assertGoalAccepts(yearGoalId: ObjectId, startDate: string): Promise<void> {
  const { goals } = await collections();
  const goal = await goals.findOne({ _id: yearGoalId });
  if (!goal) throw unprocessable("연결할 1년 목표가 없습니다.");
  const error = checkWeekInGoalYear(startDate, goal.year);
  if (error) throw unprocessable(error);
}

export async function listWeeks(filter: { goalId?: string } = {}): Promise<WeeklyPlanWithProgress[]> {
  const { weeks } = await collections();
  let query = {};
  if (filter.goalId !== undefined) {
    const goalId = parseId(filter.goalId);
    if (!goalId) return [];
    query = { yearGoalId: goalId };
  }
  const docs = await weeks.find(query).sort({ startDate: 1, createdAt: 1 }).toArray();
  return withProgress(docs);
}

export async function getWeek(id: string): Promise<WeeklyPlanWithProgress> {
  const _id = parseId(id);
  const { weeks } = await collections();
  const doc = _id && (await weeks.findOne({ _id }));
  if (!doc) throw notFound(WHAT);
  return (await withProgress([doc]))[0];
}

export async function createWeek(input: WeeklyPlanCreateInput): Promise<WeeklyPlanWithProgress> {
  const yearGoalId = new ObjectId(input.yearGoalId);
  await assertGoalAccepts(yearGoalId, input.startDate);

  const { weeks } = await collections();
  const now = new Date();
  const doc: WeeklyPlanDoc = {
    _id: new ObjectId(),
    title: input.title,
    startDate: input.startDate,
    endDate: weekEndDate(input.startDate),
    yearGoalId,
    createdAt: now,
    updatedAt: now,
  };
  await weeks.insertOne(doc);
  return toWeek(doc);
}

export async function updateWeek(id: string, input: WeeklyPlanUpdateInput): Promise<WeeklyPlanWithProgress> {
  const _id = parseId(id);
  const { weeks } = await collections();
  const current = _id && (await weeks.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  const startDate = input.startDate ?? current.startDate;
  const yearGoalId = input.yearGoalId ? new ObjectId(input.yearGoalId) : current.yearGoalId;

  if (input.startDate !== undefined || input.yearGoalId !== undefined) {
    await assertGoalAccepts(yearGoalId, startDate);
  }

  const set: Partial<WeeklyPlanDoc> = { startDate, endDate: weekEndDate(startDate), yearGoalId, updatedAt: new Date() };
  if (input.title !== undefined) set.title = input.title;

  // startDate 조건: 같은 요청이 겹쳐도 아래에서 할 일 날짜를 두 번 옮기지 않게 한다.
  const doc = await weeks.findOneAndUpdate(
    { _id: current._id, startDate: current.startDate },
    { $set: set },
    { returnDocument: "after" },
  );
  if (!doc) throw conflict("다른 곳에서 주간 계획이 바뀌었습니다. 새로고침한 뒤 다시 시도하세요.");

  // 기간을 옮기면 연결된 할 일도 같은 간격만큼 옮겨 항상 기간 안에 둔다 (PRD 4.5).
  if (startDate !== current.startDate) await moveAllTodos(current, doc);
  return (await withProgress([doc]))[0];
}

/**
 * from 주의 모든 할 일(완료 포함)을 to 주로 옮긴다. 날짜는 주 시작일로부터의 간격을 유지하고,
 * 새 날짜 보드의 각 컬럼 맨 아래로 보낸다 (계획 B10). 상태와 이월 기록은 그대로 둔다.
 */
async function moveAllTodos(from: WeeklyPlanDoc, to: WeeklyPlanDoc): Promise<void> {
  const { todos } = await collections();
  const linked = await todos.find({ weeklyPlanId: from._id }).sort({ date: 1, order: 1, createdAt: 1 }).toArray();
  if (linked.length === 0) return;
  const now = new Date();
  await todos.bulkWrite(
    linked.map((t, i) => ({
      updateOne: {
        filter: { _id: t._id, weeklyPlanId: from._id },
        update: {
          $set: {
            weeklyPlanId: to._id,
            date: carryOverDate(t.date, from.startDate, to.startDate),
            order: now.getTime() + i,
            updatedAt: now,
          },
        },
      },
    })),
    { ordered: false },
  );
}

/**
 * 주간 계획 삭제. 연결된 할 일이 있으면 moveTo 주로 모두 옮긴 뒤 지우고,
 * moveTo가 없으면 409로 막는다 (PRD 4.5: 삭제 차단 또는 재연결).
 */
export async function deleteWeek(id: string, moveTo?: string): Promise<void> {
  const _id = parseId(id);
  const { weeks, todos } = await collections();
  const current = _id && (await weeks.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  if (moveTo !== undefined) {
    const targetId = new ObjectId(moveTo);
    if (targetId.equals(current._id)) throw unprocessable("삭제할 주간 계획으로는 할 일을 옮길 수 없습니다.");
    const target = await weeks.findOne({ _id: targetId });
    if (!target) throw unprocessable("할 일을 옮길 주간 계획이 없습니다.");
    await moveAllTodos(current, target);
  }

  if (await todos.countDocuments({ weeklyPlanId: current._id }, { limit: 1 })) {
    throw conflict("연결된 할 일이 있어 삭제할 수 없습니다.");
  }
  await weeks.deleteOne({ _id: current._id });
}

/**
 * 미완료(todo, doing) 할 일을 다른 주간 계획으로 옮긴다 (PRD P1, 계획 B4–B5).
 * 상태와 statusChangedAt은 그대로, 날짜는 주 시작일로부터의 간격을 유지한다.
 * 옮긴 할 일에는 원래 주 id를 이월 기록으로 남기고 (B4), 대상 날짜 보드의 각 컬럼 맨 아래로 보낸다 (B10).
 * 실행 취소(B14)를 위해 옮기기 전의 날짜와 순서를 돌려준다.
 * 다른 목표의 주로도 옮길 수 있다 (화면이 확인 창에서 경고, B6).
 * 전제 A9와 같은 이유로 트랜잭션 없이 한 번의 bulkWrite로 쓴다.
 */
export async function carryOverUnfinished(id: string, targetWeekId: string): Promise<CarryOverResult> {
  const _id = parseId(id);
  const { weeks, todos } = await collections();
  const source = _id && (await weeks.findOne({ _id }));
  if (!source) throw notFound(WHAT);

  const targetId = new ObjectId(targetWeekId);
  if (targetId.equals(source._id)) throw unprocessable("같은 주간 계획으로는 이월할 수 없습니다.");
  const target = await weeks.findOne({ _id: targetId });
  if (!target) throw unprocessable("이월할 주간 계획이 없습니다.");
  // "다음" 주간 계획으로만 (계획 B6, 화면의 후보와 같은 규칙)
  if (target.startDate <= source.endDate) {
    throw unprocessable("이 주가 끝난 뒤 시작하는 주간 계획으로만 이월할 수 있습니다.");
  }

  const unfinished = await todos
    .find({ weeklyPlanId: source._id, status: { $in: ["todo", "doing"] } })
    .sort({ date: 1, order: 1, createdAt: 1 })
    .toArray();
  if (unfinished.length === 0) return { moved: 0, items: [] };

  const now = new Date();
  const base = now.getTime();
  const ops: AnyBulkWriteOperation<TodoDoc>[] = unfinished.map((t, i) => ({
    updateOne: {
      filter: { _id: t._id, weeklyPlanId: source._id },
      update: {
        $set: {
          weeklyPlanId: target._id,
          date: carryOverDate(t.date, source.startDate, target.startDate),
          order: base + i,
          updatedAt: now,
        },
        $push: { carriedFromWeekIds: source._id },
      },
    },
  }));
  const result = await todos.bulkWrite(ops, { ordered: false });
  return {
    moved: result.modifiedCount,
    items: unfinished.map((t) => ({ id: t._id.toHexString(), date: t.date, order: t.order ?? null })),
  };
}

/**
 * 이월 실행 취소 (계획 B14): carryOverUnfinished가 돌려준 이전 값으로 주간 계획·날짜·순서를 되돌리고
 * 마지막 이월 기록을 지운다. 상태는 이월이 바꾸지 않으므로 그대로 둔다.
 * 아직 대상 주에 있고 마지막 이월 기록이 원래 주인 할 일만 되돌린다.
 * 그 사이 지워졌거나 다른 주로 옮긴 할 일은 오류 없이 건너뛴다.
 */
export async function undoCarryOver(id: string, input: CarryOverUndoInput): Promise<{ restored: number }> {
  const _id = parseId(id);
  const { weeks, todos } = await collections();
  const source = _id && (await weeks.findOne({ _id }));
  if (!source) throw notFound(WHAT);

  // 하나라도 원래 주 기간 밖이면 아무것도 쓰지 않는다
  const outside = input.items.filter((item) => checkTodoDateInWeek(item.date, source) !== null);
  if (outside.length > 0) {
    throw unprocessable(`되돌릴 날짜가 원래 주간 계획 기간(${source.startDate} ~ ${source.endDate}) 밖입니다.`, {
      todoIds: outside.map((item) => item.id),
    });
  }

  const targetId = new ObjectId(input.targetWeekId);
  const docs = await todos
    .find(
      { _id: { $in: input.items.map((item) => new ObjectId(item.id)) }, weeklyPlanId: targetId },
      { projection: { carriedFromWeekIds: 1 } },
    )
    .toArray();
  const restorable = new Map(
    docs
      .filter((d) => d.carriedFromWeekIds?.at(-1)?.equals(source._id))
      .map((d) => [d._id.toHexString(), d.carriedFromWeekIds!.length]),
  );

  const now = new Date();
  const ops: AnyBulkWriteOperation<TodoDoc>[] = [];
  for (const item of input.items) {
    const key = item.id.toLowerCase();
    const records = restorable.get(key);
    if (records === undefined) continue;
    restorable.delete(key); // 같은 id가 두 번 와도 한 번만

    const set: Partial<TodoDoc> = { weeklyPlanId: source._id, date: item.date, updatedAt: now };
    const unset: Partial<Record<keyof TodoDoc, "">> = {};
    if (item.order === null) unset.order = "";
    else set.order = item.order;
    // 기록이 하나뿐이면 필드째 지워 이월한 적 없는 할 일과 같은 모양으로 둔다
    if (records === 1) unset.carriedFromWeekIds = "";

    ops.push({
      updateOne: {
        filter: { _id: new ObjectId(item.id), weeklyPlanId: targetId, carriedFromWeekIds: source._id },
        update: {
          $set: set,
          ...(Object.keys(unset).length > 0 && { $unset: unset }),
          ...(records > 1 && { $pop: { carriedFromWeekIds: 1 as const } }),
        },
      },
    });
  }
  if (ops.length === 0) return { restored: 0 };
  const result = await todos.bulkWrite(ops, { ordered: false });
  return { restored: result.modifiedCount };
}
