import type { Page } from "@playwright/test";

/** 로그인한 브라우저 상태. auth.setup.ts가 만들고 다른 테스트가 쓴다 (test-results는 커밋하지 않음) */
export const AUTH_FILE = "test-results/.auth/alice.json";

/** 가짜 GitHub(scripts/fake-github.mjs)를 거쳐 실제 로그인 흐름을 그대로 밟는다 */
export async function signIn(page: Page, user: "alice" | "bob") {
  await page.goto("/login");
  await page.getByRole("link", { name: "GitHub로 로그인" }).click();
  await page.getByRole("link", { name: user }).click();
  await page.waitForURL(/\/board/);
}
