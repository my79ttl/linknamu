import { expect, test } from "@playwright/test";

test("home goes to today's board", async ({ page }) => {
  await page.goto("/");
  // 날짜는 브라우저의 현지 오늘로 정해진다
  const today = await page.evaluate(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  await expect(page).toHaveURL(new RegExp(`/board\\?date=${today}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
