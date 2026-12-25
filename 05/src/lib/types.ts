// 화면과 API 응답에서 쓰는 형태. DB 문서의 ObjectId는 문자열 id로 바꿔 내보낸다.

export const STATUSES = ["todo", "doing", "done"] as const;
export type Status = (typeof STATUSES)[number];

export interface YearGoal {
  id: string;
  title: string;
  year: number;
  createdAt: string;
  updatedAt: string;
}

export interface YearGoalWithProgress extends YearGoal {
  weekCount: number;
  /** 연결된 모든 주의 done 수 합 (이월해 나간 할 일은 넣지 않음, 현재 속한 주에서만 셈) */
  doneCount: number;
  /** 연결된 모든 주의 할 일 수 합 */
  totalCount: number;
  progress: number; // 0–100, doneCount / totalCount를 한 번만 반올림. 할 일이 없으면 0 (계획 B1–B2)
}

export interface WeeklyPlan {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD, startDate + 6일
  yearGoalId: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyPlanWithProgress extends WeeklyPlan {
  doneCount: number;
  /** 지금 이 주에 있는 할 일 수 */
  totalCount: number;
  /** 이 주에서 다른 주로 이월해 나간 할 일 수 (계획 B4) */
  carriedCount: number;
  progress: number; // 0–100, doneCount / (totalCount + carriedCount)
}

export interface Todo {
  id: string;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  weeklyPlanId: string;
  status: Status;
  /** 보드 한 칸(날짜 + 상태) 안의 순서. 없으면 createdAt 순 (계획 B8–B10) */
  order?: number;
  /** 이월해 떠나온 주간 계획 id들, 이월한 순서대로 (계획 B4) */
  carriedFromWeekIds?: string[];
  statusChangedAt: string;
  createdAt: string;
  updatedAt: string;
}

/** 이월 실행 취소용 이전 값 (계획 B14). 이월 전에 order가 없던 할 일은 null */
export interface CarryOverItem {
  id: string;
  date: string;
  order: number | null;
}

export interface CarryOverResult {
  moved: number;
  items: CarryOverItem[];
}
