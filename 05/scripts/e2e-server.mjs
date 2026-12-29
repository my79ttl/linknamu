// E2E 테스트용 서버: 메모리 MongoDB를 띄운 뒤 그 주소로 next dev를 실행한다.
// 실제 Atlas DB와 GitHub에는 절대 연결하지 않는다 (가짜 GitHub는 다음 포트에서 돈다).
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";
import { startFakeGitHub } from "./fake-github.mjs";

const port = process.argv[2] ?? "3005";
const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
const oauth = { clientId: "e2e-client", clientSecret: "e2e-secret" };
const github = await startFakeGitHub({ port: Number(port) + 1, ...oauth });

const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--port", port], {
  stdio: "inherit",
  env: {
    ...process.env,
    MONGODB_URI: mongod.getUri(),
    MONGODB_DB: "e2e",
    GITHUB_CLIENT_ID: oauth.clientId,
    GITHUB_CLIENT_SECRET: oauth.clientSecret,
    GITHUB_WEB_URL: github.url,
    GITHUB_API_URL: github.url,
  },
});

let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  next.kill();
  github.close();
  await mongod.stop();
  process.exit(code);
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
next.on("exit", (code) => stop(code ?? 0));
