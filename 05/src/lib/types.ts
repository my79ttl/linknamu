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
  totalCount: number;
  progress: number; // 0–100
}

export interface Todo {
  id: string;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  weeklyPlanId: string;
  status: Status;
  statusChangedAt: string;
  createdAt: string;
  updatedAt: string;
}
