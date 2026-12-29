import { defineConfig, devices } from "@playwright/test";
import { AUTH_FILE } from "./tests/e2e/auth";

const PORT = 3005;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "setup", testMatch: "auth.setup.ts" },
    { name: "desktop", use: { ...devices["Desktop Chrome"], storageState: AUTH_FILE }, dependencies: ["setup"] },
    // 모바일 우선 (AC12: 360px 폭)
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, hasTouch: true, storageState: AUTH_FILE },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    // 메모리 MongoDB + 가짜 GitHub + next dev (scripts/e2e-server.mjs)
    command: `node scripts/e2e-server.mjs ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 180_000,
    // 실제 DB에 연결된 개발 서버를 잘못 재사용하지 않도록 항상 새로 띄운다.
    reuseExistingServer: false,
  },
});
