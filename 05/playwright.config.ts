import { defineConfig, devices } from "@playwright/test";

const PORT = 3005;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // 모바일 우선 (AC12: 360px 폭)
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, hasTouch: true } },
  ],
  webServer: {
    // 메모리 MongoDB + next dev (scripts/e2e-server.mjs)
    command: `node scripts/e2e-server.mjs ${PORT}`,
    url: `http://localhost:${PORT}/api/goals`,
    timeout: 180_000,
    // 실제 DB에 연결된 개발 서버를 잘못 재사용하지 않도록 항상 새로 띄운다.
    reuseExistingServer: false,
  },
});
