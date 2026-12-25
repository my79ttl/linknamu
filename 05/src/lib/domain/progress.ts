/**
 * 주간 진행률 (PRD 4.6): done 수 / 전체 수 × 100, 정수로 반올림.
 * 할 일이 0개이면 0%.
 */
export function calcProgress(done: number, total: number): number {
  if (!Number.isInteger(done) || !Number.isInteger(total) || done < 0 || total < 0 || done > total) {
    throw new RangeError(`잘못된 개수입니다: done=${done}, total=${total}`);
  }
  if (total === 0) return 0;
  return Math.round((done / total) * 100);
}

/**
 * 1년 목표 진행률 (PRD P1, 계획 B1–B2): 연결된 모든 주의 done 수 합 ÷ 할 일 수 합 × 100.
 * 합을 먼저 구한 뒤 마지막에 한 번만 반올림한다. 할 일이 하나도 없으면(주간 계획이 없는 경우 포함) 0%.
 * 이월해 나간 할 일은 넣지 않는다: 현재 속한 주에서 이미 세므로 (B4).
 */
export function calcGoalProgress(weeks: ReadonlyArray<{ done: number; total: number }>): number {
  let doneSum = 0;
  let totalSum = 0;
  for (const { done, total } of weeks) {
    calcProgress(done, total); // 개수 검사
    doneSum += done;
    totalSum += total;
  }
  return calcProgress(doneSum, totalSum);
}
