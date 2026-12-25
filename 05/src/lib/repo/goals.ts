import { ObjectId } from "mongodb";
import { collections, type YearGoalDoc } from "@/lib/db";
import { yearOf } from "@/lib/domain/dates";
import { conflict, notFound, unprocessable } from "@/lib/errors";
import { parseId, toGoal } from "@/lib/repo/mappers";
import { countTodos } from "@/lib/repo/weeks";
import type { YearGoalWithProgress } from "@/lib/types";
import type { YearGoalCreateInput, YearGoalUpdateInput } from "@/lib/validation";

const WHAT = "1년 목표";

/**
 * 목표마다 연결된 주간 계획의 done / 전체 수를 붙인다 (계획 B1–B3).
 * 목표 수와 관계없이 쿼리는 주간 계획 1번 + 할 일 집계 1번.
 */
async function withProgress(docs: YearGoalDoc[]): Promise<YearGoalWithProgress[]> {
  if (docs.length === 0) return [];
  const { weeks } = await collections();
  const linked = await weeks
    .find({ yearGoalId: { $in: docs.map((d) => d._id) } }, { projection: { yearGoalId: 1 } })
    .toArray();
  const counts = await countTodos(linked.map((w) => w._id));

  const byGoal = new Map<string, { done: number; total: number }[]>();
  for (const w of linked) {
    const key = w.yearGoalId.toHexString();
    const list = byGoal.get(key) ?? [];
    list.push(counts.get(w._id.toHexString()) ?? { done: 0, total: 0 });
    byGoal.set(key, list);
  }
  return docs.map((d) => toGoal(d, byGoal.get(d._id.toHexString())));
}

export async function listGoals(): Promise<YearGoalWithProgress[]> {
  const { goals } = await collections();
  const docs = await goals.find().sort({ year: -1, createdAt: 1 }).toArray();
  return withProgress(docs);
}

export async function getGoal(id: string): Promise<YearGoalWithProgress> {
  const _id = parseId(id);
  const { goals } = await collections();
  const doc = _id && (await goals.findOne({ _id }));
  if (!doc) throw notFound(WHAT);
  return (await withProgress([doc]))[0];
}

export async function createGoal(input: YearGoalCreateInput): Promise<YearGoalWithProgress> {
  const { goals } = await collections();
  const now = new Date();
  const doc = { _id: new ObjectId(), ...input, createdAt: now, updatedAt: now };
  await goals.insertOne(doc);
  return toGoal(doc);
}

export async function updateGoal(id: string, input: YearGoalUpdateInput): Promise<YearGoalWithProgress> {
  const _id = parseId(id);
  const { goals, weeks } = await collections();
  const current = _id && (await goals.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  // 연도를 바꾸면 연결된 주간 계획들이 새 연도 밖에 남을 수 있다 (전제 A6).
  if (input.year !== undefined && input.year !== current.year) {
    const linked = await weeks.find({ yearGoalId: current._id }, { projection: { startDate: 1 } }).toArray();
    const outside = linked.filter((w) => yearOf(w.startDate) !== input.year);
    if (outside.length > 0) {
      throw unprocessable(
        `연결된 주간 계획 ${outside.length}개가 ${input.year}년 밖에 있어 연도를 바꿀 수 없습니다.`,
        { weeklyPlanIds: outside.map((w) => w._id.toHexString()) },
      );
    }
  }

  const doc = await goals.findOneAndUpdate(
    { _id: current._id },
    { $set: { ...input, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!doc) throw notFound(WHAT);
  return (await withProgress([doc]))[0];
}

export async function deleteGoal(id: string): Promise<void> {
  const _id = parseId(id);
  const { goals, weeks } = await collections();
  const current = _id && (await goals.findOne({ _id }));
  if (!current) throw notFound(WHAT);

  if (await weeks.countDocuments({ yearGoalId: current._id }, { limit: 1 })) {
    throw conflict("연결된 주간 계획이 있어 삭제할 수 없습니다.");
  }
  await goals.deleteOne({ _id: current._id });
}
