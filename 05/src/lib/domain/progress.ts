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
