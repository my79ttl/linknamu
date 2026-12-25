import { expect, test, type Page } from "@playwright/test";

const uid = () => Math.random().toString(36).slice(2, 8);
const iso = (d: Date) => d.toISOString().slice(0, 10);

async function drag(page: Page, from: ReturnType<Page["getByRole"]>, to: ReturnType<Page["getByRole"]>) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 5 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 15 });
  await page.mouse.up();
}

/**
 * 계획 7절 6번 시나리오를 화면 조작만으로 따라간다:
 * 목표 → 주간 → 할 일 3개 → 1개를 done으로 끌기 → 주간 33% → 목표 화면에서 연결된 주간 확인
 */
test("full journey: goal → week → 3 todos → drag one to done → 33%", async ({ page }) => {
  const goal = `여정목표-${uid()}`;
  const week = `여정주-${uid()}`;
  const start = new Date(Date.UTC(2026, 0, 1 + Math.floor(Math.random() * 350)));
  const startDate = iso(start);
  const endDate = iso(new Date(start.getTime() + 6 * 86_400_000));
  const day = iso(new Date(start.getTime() + 2 * 86_400_000));

  // 1. 1년 목표
  await page.goto("/goals");
  const goalForm = page.getByRole("form", { name: "1년 목표 추가" });
  await goalForm.getByLabel("목표", { exact: true }).fill(goal);
  await goalForm.getByLabel("연도").fill("2026");
  await goalForm.getByRole("button", { name: "목표 추가" }).click();

  // 2. 주간 계획 (목표 화면에서)
  await page.getByRole("link", { name: goal }).click();
  const weekForm = page.getByRole("form", { name: "주간 계획 추가" });
  await weekForm.getByLabel("주간 계획").fill(week);
  await weekForm.getByLabel("시작일").fill(startDate);
  await weekForm.getByRole("button", { name: "주간 계획 추가" }).click();
  await expect(page.getByRole("article", { name: week })).toBeVisible();

  // 3. 보드에서 할 일 3개
  await page.goto(`/board?date=${day}`);
  const todoForm = page.getByRole("form", { name: "할 일 추가" });
  await todoForm.getByLabel("주간 계획").selectOption({ label: `${week} (${startDate} ~ ${endDate})` });
  const titles = [`가-${uid()}`, `나-${uid()}`, `다-${uid()}`];
  for (const t of titles) {
    await todoForm.getByLabel("할 일", { exact: true }).fill(t);
    await todoForm.getByRole("button", { name: "할 일 추가" }).click();
    await expect(page.getByRole("button", { name: t })).toBeVisible();
  }

  // 4. 하나를 완료로 끌기
  await page.waitForLoadState("networkidle");
  const done = page.getByRole("region", { name: "완료 컬럼" });
  // 좁은 화면에서는 컬럼이 세로로 쌓여 완료 컬럼이 화면 밖에 있을 수 있다.
  // 완료 컬럼과 가장 가까운 마지막 카드를 끈다.
  const last = page.getByRole("button", { name: titles[2] });
  // 카드를 고정 머리글(높이 57px) 바로 아래로 올리면 완료 컬럼도 함께 화면에 들어온다.
  await last.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 80));
  await expect(last).toBeInViewport();
  await expect(done).toBeInViewport();
  await drag(page, last, done);
  await expect(done.getByRole("button", { name: titles[2] })).toHaveAttribute("aria-busy", "false");

  // 5. 주간 계획 화면에서 33%
  await page.goto("/weeks");
  const card = page.getByRole("article", { name: week });
  await expect(card.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "33");
  await expect(card).toContainText("진행률 1/3");

  // 6. 1년 목표 화면에서 연결된 주간 계획 확인 (PRD 3절 7번)
  await card.getByRole("link", { name: goal }).click();
  await expect(page.getByRole("region", { name: "연결된 주간 계획" }).getByRole("article", { name: week })).toContainText(
    "33%",
  );
});

test("unknown ids show the Korean not-found page", async ({ page }) => {
  for (const path of ["/goals/000000000000000000000000", "/weeks/not-an-id"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "찾을 수 없는 페이지입니다" })).toBeVisible();
  }
});

test("AC12: no horizontal scrolling on any page", async ({ page }) => {
  const width = page.viewportSize()!.width;
  for (const path of ["/board?date=2026-12-22", "/board?date=2026-12-22&view=list", "/todos", "/weeks", "/goals"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, path).toBeLessThanOrEqual(width);
  }
});
