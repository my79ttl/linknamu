import { ObjectId } from "mongodb";
import { collections, type WeeklyPlanDoc } from "@/lib/db";
import { weekEndDate } from "@/lib/domain/dates";
import { conflict, notFound, unprocessable } from "@/lib/errors";
import { parseId, toWeek } from "@/lib/repo/mappers";
import type { WeeklyPlanWithProgress } from "@/lib/types";
import {
  checkWeekInGoalYear,
  findTodosOutsideWeek,
  type WeeklyPlanCreateInput,
  type WeeklyPlanUpdateInput,
} from "@/lib/validation";

const WHAT = "주간 계획";

/** 주간 계획별 done / 전체 할 일 수. 진행률은 저장하지 않고 조회 때 계산한다 (전제 A8). */
async function countTodos(weekIds: ObjectId[]): Promise<Map<string, { done: number; total: number }>> {
  const { todos } = await collections();
  const rows = await todos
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
    .toArray();
  return new Map(rows.map((r) => [r._id.toHexString(), { done: r.done, total: r.total }]));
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
  const { weeks, todos } = await collections();
  const current = _id && (await weeks.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  const startDate = input.startDate ?? current.startDate;
  const yearGoalId = input.yearGoalId ? new ObjectId(input.yearGoalId) : current.yearGoalId;

  if (input.startDate !== undefined || input.yearGoalId !== undefined) {
    await assertGoalAccepts(yearGoalId, startDate);
  }

  // 기간을 옮기면 이미 연결된 할 일이 새 기간 밖에 남을 수 있다.
  if (startDate !== current.startDate) {
    const linked = await todos.find({ weeklyPlanId: current._id }, { projection: { date: 1 } }).toArray();
    const outside = findTodosOutsideWeek(linked, startDate);
    if (outside.length > 0) {
      throw unprocessable(`새 기간 밖에 있는 할 일이 ${outside.length}개 있어 기간을 바꿀 수 없습니다.`, {
        todoIds: outside.map((t) => t._id.toHexString()),
      });
    }
  }

  const set: Partial<WeeklyPlanDoc> = { startDate, endDate: weekEndDate(startDate), yearGoalId, updatedAt: new Date() };
  if (input.title !== undefined) set.title = input.title;

  const doc = await weeks.findOneAndUpdate({ _id: current._id }, { $set: set }, { returnDocument: "after" });
  if (!doc) throw notFound(WHAT);
  return (await withProgress([doc]))[0];
}

export async function deleteWeek(id: string): Promise<void> {
  const _id = parseId(id);
  const { weeks, todos } = await collections();
  const current = _id && (await weeks.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  if (await todos.countDocuments({ weeklyPlanId: current._id }, { limit: 1 })) {
    throw conflict("연결된 할 일이 있어 삭제할 수 없습니다.");
  }
  await weeks.deleteOne({ _id: current._id });
}
