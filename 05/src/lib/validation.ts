import { z } from "zod";
import { isValidDateString, isWithin, weekEndDate, yearOf } from "@/lib/domain/dates";
import { STATUSES } from "@/lib/types";

// ---------- 기본 필드 ----------

// mongodb 패키지를 클라이언트 번들에 끌어오지 않도록 ObjectId 형식은 정규식으로 검사한다.
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "잘못된 id 형식입니다.");

const dateString = z.string().refine(isValidDateString, "날짜는 YYYY-MM-DD 형식의 실제 날짜여야 합니다.");

const title = z.string().trim().min(1, "제목은 필수입니다.").max(100, "제목은 100자 이하여야 합니다.");

export const statusSchema = z.enum(STATUSES);

function nonEmpty<T extends z.ZodObject>(schema: T) {
  return schema.refine((v) => Object.keys(v).length > 0, "변경할 항목이 없습니다.");
}

// ---------- 1년 목표 ----------

export const yearGoalCreateSchema = z.object({
  title,
  year: z.number().int("연도는 정수여야 합니다.").min(2000).max(2100),
});
export const yearGoalUpdateSchema = nonEmpty(yearGoalCreateSchema.partial());

// ---------- 주간 계획 (endDate는 서버가 계산) ----------

export const weeklyPlanCreateSchema = z.object({
  title,
  startDate: dateString,
  yearGoalId: objectId,
});
export const weeklyPlanUpdateSchema = nonEmpty(weeklyPlanCreateSchema.partial());

// ---------- 할 일 (status 기본값 todo는 서버가 정함, PRD 4.2) ----------

export const todoCreateSchema = z.object({
  title,
  description: z.string().trim().max(1000, "설명은 1000자 이하여야 합니다.").optional(),
  date: dateString,
  weeklyPlanId: objectId,
});
export const todoUpdateSchema = nonEmpty(todoCreateSchema.extend({ status: statusSchema }).partial());
export const todoStatusSchema = z.object({ status: statusSchema });

/** 보드에서 놓은 뒤 대상 컬럼의 전체 순서 (계획 B9) */
export const todoMoveSchema = z.object({
  status: statusSchema,
  orderedIds: z
    .array(objectId)
    .min(1, "orderedIds가 비어 있습니다.")
    .max(500, "orderedIds가 너무 깁니다.")
    .refine((ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length, "orderedIds에 중복된 id가 있습니다."),
});

export const carryOverSchema = z.object({ targetWeekId: objectId });

/** 이월 실행 취소: 이월 응답의 items를 그대로 돌려보낸다 (계획 B14) */
export const carryOverUndoSchema = z.object({
  targetWeekId: objectId,
  items: z
    .array(z.object({ id: objectId, date: dateString, order: z.number().nullable() }))
    .max(500, "items가 너무 깁니다."),
});

export type YearGoalCreateInput = z.infer<typeof yearGoalCreateSchema>;
export type YearGoalUpdateInput = z.infer<typeof yearGoalUpdateSchema>;
export type WeeklyPlanCreateInput = z.infer<typeof weeklyPlanCreateSchema>;
export type WeeklyPlanUpdateInput = z.infer<typeof weeklyPlanUpdateSchema>;
export type TodoCreateInput = z.infer<typeof todoCreateSchema>;
export type TodoUpdateInput = z.infer<typeof todoUpdateSchema>;
export type TodoMoveInput = z.infer<typeof todoMoveSchema>;
export type CarryOverUndoInput = z.infer<typeof carryOverUndoSchema>;

// ---------- 항목 사이 규칙 (오류 메시지 또는 null) ----------

/** 할 일 날짜는 연결된 주간 계획 기간 안이어야 한다 (PRD 4.5). */
export function checkTodoDateInWeek(
  date: string,
  week: { startDate: string; endDate: string },
): string | null {
  return isWithin(date, week.startDate, week.endDate)
    ? null
    : `할 일 날짜는 주간 계획 기간(${week.startDate} ~ ${week.endDate}) 안이어야 합니다.`;
}

/** 주간 계획 시작일의 연도는 연결된 1년 목표의 연도와 같아야 한다 (전제 A6). */
export function checkWeekInGoalYear(startDate: string, goalYear: number): string | null {
  return yearOf(startDate) === goalYear
    ? null
    : `주간 계획 시작일은 ${goalYear}년 안이어야 합니다.`;
}

/** 주간 계획 기간을 newStartDate부터 7일로 바꿨을 때 범위를 벗어나는 할 일들. */
export function findTodosOutsideWeek<T extends { date: string }>(todos: T[], newStartDate: string): T[] {
  const end = weekEndDate(newStartDate);
  return todos.filter((t) => !isWithin(t.date, newStartDate, end));
}
