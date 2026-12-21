import { MongoMemoryServer } from "mongodb-memory-server";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll } from "vitest";
import { closeDb, getDb } from "@/lib/db";

/** 테스트 파일마다 메모리 MongoDB를 띄우고, 테스트마다 데이터를 비운다. */
export function setupMemoryDb(): void {
  let mongod: MongoMemoryServer;

  beforeAll(async () => {
    // Windows에서는 첫 실행 때 바이너리 검사로 기동이 느릴 수 있어 기본 10초보다 넉넉히 준다.
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
    process.env.MONGODB_URI = mongod.getUri();
    process.env.MONGODB_DB = "test";
  }, 180_000); // 첫 실행 때 mongod 바이너리를 내려받는다

  afterEach(async () => {
    const db = await getDb();
    await Promise.all(["yearGoals", "weeklyPlans", "todos"].map((c) => db.collection(c).deleteMany({})));
  });

  afterAll(async () => {
    await closeDb();
    await mongod?.stop();
  });
}

export function req(method: string, path: string, body?: unknown): NextRequest {
  return new NextRequest(new URL(path, "http://localhost"), {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

export function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}

/** 응답 상태와 JSON 본문 (204면 body는 null) */
export async function read<T = LooseBody>(res: Response): Promise<{ status: number; body: T }> {
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** 오류 응답({ error, details }) 등 형태를 따로 지정하지 않을 때의 본문 */
type LooseBody = { error?: string; details?: unknown; [key: string]: unknown };

export const MISSING_ID = "0".repeat(24);
