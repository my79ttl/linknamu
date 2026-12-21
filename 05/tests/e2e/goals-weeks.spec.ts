import { expect, test, type Page } from "@playwright/test";

// 테스트들이 같은 DB를 함께 쓰므로 이름에 고유 꼬리표를 붙인다.
const uid = () => Math.random().toString(36).slice(2, 8);

async function createGoal(page: Page, title: string, year = "2026") {
  await page.goto("/goals");
  const form = page.getByRole("form", { name: "1년 목표 추가" });
  await form.getByLabel("목표", { exact: true }).fill(title);
  await form.getByLabel("연도").fill(year);
  await form.getByRole("button", { name: "목표 추가" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
}

async function addWeekOnGoalPage(page: Page, title: string, startDate: string) {
  const form = page.getByRole("form", { name: "주간 계획 추가" });
  await form.getByLabel("주간 계획").fill(title);
  await form.getByLabel("시작일").fill(startDate);
  await form.getByRole("button", { name: "주간 계획 추가" }).click();
}

test("create a goal, add a week from its page, see end date and 0% progress", async ({ page }) => {
  const goal = `건강-${uid()}`;
  const week = `1주차-${uid()}`;
  await createGoal(page, goal);

  await page.getByRole("link", { name: goal }).click();
  await expect(page.getByRole("heading", { name: goal, level: 1 })).toBeVisible();

  // 시작일을 고르면 종료일 미리보기 (시작일 + 6일)
  await page.getByRole("form", { name: "주간 계획 추가" }).getByLabel("시작일").fill("2026-12-21");
  await expect(page.getByText("기간: 2026-12-21 ~ 2026-12-27 (7일)")).toBeVisible();

  await addWeekOnGoalPage(page, week, "2026-12-21");
  const card = page.getByRole("article", { name: week });
  await expect(card).toContainText("2026-12-21 ~ 2026-12-27");
  await expect(card.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  await expect(card).toContainText("0%");
});

test("AC11: goal page shows only its own weeks", async ({ page }) => {
  const [goalA, goalB] = [`A-${uid()}`, `B-${uid()}`];
  const [weekA, weekB] = [`A주-${uid()}`, `B주-${uid()}`];

  await createGoal(page, goalB);
  await page.getByRole("link", { name: goalB }).click();
  await addWeekOnGoalPage(page, weekB, "2026-12-14");
  await expect(page.getByRole("article", { name: weekB })).toBeVisible();

  await createGoal(page, goalA);
  await page.getByRole("link", { name: goalA }).click();
  await addWeekOnGoalPage(page, weekA, "2026-12-21");

  const linked = page.getByRole("region", { name: "연결된 주간 계획" });
  await expect(linked.getByRole("article", { name: weekA })).toBeVisible();
  await expect(linked.getByRole("article", { name: weekB })).toHaveCount(0);
});

test("deleting a goal with weeks is blocked with a message; cancel keeps it", async ({ page }) => {
  const goal = `삭제-${uid()}`;
  await createGoal(page, goal);
  await page.getByRole("link", { name: goal }).click();
  await addWeekOnGoalPage(page, `주-${uid()}`, "2026-12-21");

  const goalCard = page.getByRole("article", { name: goal });

  // 취소하면 아무 일도 없음
  await goalCard.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "취소" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // 확인하면 409 메시지
  await goalCard.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "삭제" }).click();
  await expect(goalCard.getByRole("alert")).toHaveText("연결된 주간 계획이 있어 삭제할 수 없습니다.");
  await expect(page.getByRole("heading", { name: goal, level: 1 })).toBeVisible();
});

test("a goal without weeks can be deleted", async ({ page }) => {
  const goal = `빈목표-${uid()}`;
  await createGoal(page, goal);
  const card = page.getByRole("article", { name: goal });
  await card.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "삭제" }).click();
  await expect(page.getByRole("article", { name: goal })).toHaveCount(0);
});

test("a week start outside the goal year shows the server message", async ({ page }) => {
  const goal = `연도-${uid()}`;
  await createGoal(page, goal, "2027");
  await page.goto("/weeks");
  const form = page.getByRole("form", { name: "주간 계획 추가" });
  await form.getByLabel("주간 계획").fill(`주-${uid()}`);
  await form.getByLabel("1년 목표").selectOption({ label: `2027 · ${goal}` });
  // 브라우저 min/max 검사를 피해 서버 검증을 직접 확인한다
  await page.waitForLoadState("networkidle"); // 하이드레이션 전에 DOM을 바꾸면 React가 불일치 경고를 낸다
  await form.evaluate((f: HTMLFormElement) => (f.noValidate = true));
  await form.getByLabel("시작일").fill("2026-12-21");
  await form.getByRole("button", { name: "주간 계획 추가" }).click();
  await expect(form.getByRole("alert")).toHaveText("주간 계획 시작일은 2027년 안이어야 합니다.");
});
