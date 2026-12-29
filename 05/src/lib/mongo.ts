import { MongoClient, type Db } from "mongodb";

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
    db.collection("todos").createIndex({ weeklyPlanId: 1, status: 1 }),
    db.collection("todos").createIndex({ user_id: 1, date: 1, status: 1, order: 1 }),
    db.collection("todos").createIndex({ carriedFromWeekIds: 1 }),
    db.collection("weeklyPlans").createIndex({ yearGoalId: 1 }),
    db.collection("weeklyPlans").createIndex({ user_id: 1 }),
    db.collection("yearGoals").createIndex({ user_id: 1 }),
    db.collection("users").createIndex({ github_id: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }), // 만료된 세션 자동 삭제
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
