import { MongoClient, type Collection, type Db, type ObjectId } from "mongodb";
import type { Status } from "@/lib/types";

// ---------- DB 문서 형태 ----------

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

// ---------- 연결 ----------

// 개발 모드의 HMR이나 서버리스 환경에서 연결이 계속 늘어나지 않도록
// 연결 Promise를 전역에 한 번만 만들어 재사용한다.
const globalForMongo = globalThis as unknown as {
  _mongoDbPromise?: Promise<{ client: MongoClient; db: Db }>;
};

async function connect(): Promise<{ client: MongoClient; db: Db }> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI 환경 변수가 없습니다. .env.local을 확인하세요.");
  }
  const client = await new MongoClient(uri).connect();
  const db = client.db(process.env.MONGODB_DB ?? "todo-app");
  await Promise.all([
    db.collection("todos").createIndex({ date: 1 }),
    db.collection("todos").createIndex({ weeklyPlanId: 1, status: 1 }),
    db.collection("todos").createIndex({ date: 1, status: 1, order: 1 }),
    db.collection("todos").createIndex({ carriedFromWeekIds: 1 }),
    db.collection("weeklyPlans").createIndex({ yearGoalId: 1 }),
  ]);
  return { client, db };
}

export async function getDb(): Promise<Db> {
  if (!globalForMongo._mongoDbPromise) {
    globalForMongo._mongoDbPromise = connect().catch((err) => {
      // 실패한 연결을 캐시하지 않아 다음 요청에서 다시 시도한다.
      globalForMongo._mongoDbPromise = undefined;
      throw err;
    });
  }
  return (await globalForMongo._mongoDbPromise).db;
}

/** 테스트 정리용 */
export async function closeDb(): Promise<void> {
  const pending = globalForMongo._mongoDbPromise;
  globalForMongo._mongoDbPromise = undefined;
  if (pending) await (await pending).client.close();
}

export async function collections(): Promise<{
  goals: Collection<YearGoalDoc>;
  weeks: Collection<WeeklyPlanDoc>;
  todos: Collection<TodoDoc>;
}> {
  const db = await getDb();
  return {
    goals: db.collection<YearGoalDoc>("yearGoals"),
    weeks: db.collection<WeeklyPlanDoc>("weeklyPlans"),
    todos: db.collection<TodoDoc>("todos"),
  };
}
