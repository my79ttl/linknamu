// 날짜는 시간대 없는 "YYYY-MM-DD" 문자열로만 다룬다 (계획 전제 A4).
// Date 변환은 이 파일 안에서 UTC 기준으로만 한다.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDateString(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function assertDate(value: string): void {
  if (!isValidDateString(value)) {
    throw new RangeError(`잘못된 날짜 형식입니다: "${value}" (YYYY-MM-DD)`);
  }
}

export function addDays(date: string, days: number): string {
  assertDate(date);
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 주간 계획 종료일 = 시작일 + 6일 (PRD 4.4, 전제 A5) */
export function weekEndDate(startDate: string): string {
  return addDays(startDate, 6);
}

/** start ≤ date ≤ end. 같은 형식의 ISO 날짜 문자열은 사전순 비교가 곧 날짜 비교다. */
export function isWithin(date: string, start: string, end: string): boolean {
  assertDate(date);
  assertDate(start);
  assertDate(end);
  return start <= date && date <= end;
}

/** 요일: 0(일) – 6(토) */
export function weekdayOf(date: string): number {
  assertDate(date);
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

/** "12월 21일 (월)" */
export function formatDateKo(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m}월 ${d}일 (${WEEKDAY_KO[weekdayOf(date)]})`;
}

/** 브라우저의 현지 날짜 (YYYY-MM-DD). 서버 시간대와 무관하게 사용자의 "오늘"을 구한다. */
export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function yearOf(date: string): number {
  assertDate(date);
  return Number(date.slice(0, 4));
}

/** to − from (일). 같은 날이면 0 */
export function diffDays(to: string, from: string): number {
  assertDate(to);
  assertDate(from);
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
