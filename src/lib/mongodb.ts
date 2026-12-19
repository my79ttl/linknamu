import { MongoClient } from "mongodb";

// 개발 모드에서는 핫 리로드마다 모듈이 다시 실행되므로,
// 연결을 globalThis에 보관해 커넥션이 계속 늘어나지 않게 한다.
const globalForMongo = globalThis as unknown as {
  _mongoClientPromise?: Promise<MongoClient>;
};

function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI 환경 변수가 설정되지 않았습니다. .env.local을 확인하세요.");
  }
  if (!globalForMongo._mongoClientPromise) {
    globalForMongo._mongoClientPromise = new MongoClient(uri).connect();
    // 연결에 실패하면 캐시를 지워 다음 요청에서 다시 시도한다.
    globalForMongo._mongoClientPromise.catch(() => {
      globalForMongo._mongoClientPromise = undefined;
    });
  }
  return globalForMongo._mongoClientPromise;
}

export type ClickDoc = {
  _id: string; // 링크 id (profile.ts의 LinkItem.id)
  count: number;
};

/** 링크별 클릭 수를 저장하는 컬렉션: linknamu.clicks */
export async function getClicksCollection() {
  const client = await getClientPromise();
  return client.db("linknamu").collection<ClickDoc>("clicks");
}
