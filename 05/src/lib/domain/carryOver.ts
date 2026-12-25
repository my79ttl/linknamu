import { addDays, diffDays } from "@/lib/domain/dates";

// 미완료 할 일 이월 (PRD P1, 계획 B4–B6). 순수 함수.

/**
 * 이월 후 날짜 = 대상 주 시작일 + (원래 날짜 − 원래 주 시작일) (계획 B5).
 * 두 주 모두 7일이라 원래 날짜가 원래 주 안에 있으면 결과도 대상 주 안이다.
 */
export function carryOverDate(date: string, sourceStart: string, targetStart: string): string {
  return addDays(targetStart, diffDays(date, sourceStart));
}

/** 이월 후보 (계획 B6): 원래 주 종료일 이후에 시작하는 주. 목표는 달라도 된다. */
export function isCarryCandidate(w: { id: string; startDate: string }, source: { id: string; endDate: string }): boolean {
  return w.id !== source.id && w.startDate > source.endDate;
}

/**
 * 기본 이월 대상 (계획 B6): 후보 중 원래 주와 **같은 목표**의 가장 빠른 주.
 * 시작일이 같으면 먼저 만든 주. 같은 목표의 후보가 없으면 undefined (사용자가 직접 고른다).
 */
export function defaultCarryTarget<W extends { id: string; startDate: string; createdAt: string; yearGoalId: string }>(
  weeks: readonly W[],
  source: { id: string; endDate: string; yearGoalId: string },
): W | undefined {
  let best: W | undefined;
  for (const w of weeks) {
    if (w.yearGoalId !== source.yearGoalId || !isCarryCandidate(w, source)) continue;
    if (!best || w.startDate < best.startDate || (w.startDate === best.startDate && w.createdAt < best.createdAt)) {
      best = w;
    }
  }
  return best;
}
