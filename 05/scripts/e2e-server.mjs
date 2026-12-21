// E2E 테스트용 서버: 메모리 MongoDB를 띄운 뒤 그 주소로 next dev를 실행한다.
// 실제 Atlas DB에는 절대 연결하지 않는다.
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";

const port = process.argv[2] ?? "3005";
const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });

const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--port", port], {
  stdio: "inherit",
  env: { ...process.env, MONGODB_URI: mongod.getUri(), MONGODB_DB: "e2e" },
});

let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  next.kill();
  await mongod.stop();
  process.exit(code);
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
next.on("exit", (code) => stop(code ?? 0));
