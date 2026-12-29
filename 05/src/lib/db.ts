import type { ObjectId } from "mongodb";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/mongo";
import type { Status } from "@/lib/types";
import { UserCollection } from "@/lib/userCollection";

export { closeDb, getDb } from "@/lib/mongo";

// ---------- DB 문서 형태 (user_id는 UserCollection이 넣고 거른다) ----------

export interface YearGoalDoc {
  _id: ObjectId;
  title: string;
  year: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WeeklyPlanDoc {
  _id: ObjectId;
  title: string;
  startDate: string;
  endDate: string;
  yearGoalId: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface TodoDoc {
  _id: ObjectId;
  title: string;
  description?: string;
  date: string;
  weeklyPlanId: ObjectId;
  status: Status;
  /** 보드 한 칸(날짜 + 상태) 안의 순서. P1 이전 문서에는 없다 (계획 B10) */
  order?: number;
  /** 이월해 떠나온 주간 계획 id들, 이월한 순서대로 (계획 B4). 5단계 이전 문서와 이월한 적 없는 문서에는 없다 */
  carriedFromWeekIds?: ObjectId[];
  statusChangedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ---------- 컬렉션 ----------

/**
 * 로그인한 사용자의 데이터만 보이는 컬렉션들. 로그인하지 않았으면 401을 던진다.
 * 저장소(lib/repo)는 이 함수로만 DB를 쓰므로 사용자 구분을 따로 신경 쓰지 않아도 된다.
 */
export async function collections(): Promise<{
  goals: UserCollection<YearGoalDoc>;
  weeks: UserCollection<WeeklyPlanDoc>;
  todos: UserCollection<TodoDoc>;
}> {
  const { _id: userId } = await requireUser();
  const db = await getDb();
  return {
    goals: new UserCollection(db.collection("yearGoals"), userId),
    weeks: new UserCollection(db.collection("weeklyPlans"), userId),
    todos: new UserCollection(db.collection("todos"), userId),
  };
}
