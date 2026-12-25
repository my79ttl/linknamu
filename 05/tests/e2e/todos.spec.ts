import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const uid = () => Math.random().toString(36).slice(2, 8);

/** API로 목표 + 주간 계획을 준비한다 (화면 조작은 이 파일의 관심사가 아님) */
async function seedWeek(request: APIRequestContext, startDate = "2026-12-21") {
  const goal = await (await request.post("/api/goals", { data: { title: `목표-${uid()}`, year: 2026 } })).json();
  const res = await request.post("/api/weeks", {
    data: { title: `주-${uid()}`, startDate, yearGoalId: goal.id },
  });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: string; title: string; startDate: string; endDate: string };
}

async function addTodoOnBoard(page: Page, title: string) {
  const form = page.getByRole("form", { name: "할 일 추가" });
  await form.getByLabel("할 일", { exact: true }).fill(title);
  await form.getByRole("button", { name: "할 일 추가" }).click();
  await expect(page.getByRole("listitem", { name: title })).toBeVisible();
}

test("create a todo on the board for the viewed date", async ({ page, request }) => {
  const week = await seedWeek(request);
  const title = `운동-${uid()}`;
  await page.goto("/board?date=2026-12-23&view=list");
  await expect(page.getByRole("heading", { name: "12월 23일 (수)" })).toBeVisible();

  const form = page.getByRole("form", { name: "할 일 추가" });
  // 보고 있는 날짜를 포함하는 주가 기본 선택되고, 날짜 입력은 그 주 기간으로 제한된다
  await form.getByLabel("주간 계획").selectOption({ label: `${week.title} (2026-12-21 ~ 2026-12-27)` });
  await expect(form.getByLabel("날짜")).toHaveValue("2026-12-23");
  await expect(form.getByLabel("날짜")).toHaveAttribute("min", "2026-12-21");
  await expect(form.getByLabel("날짜")).toHaveAttribute("max", "2026-12-27");

  await addTodoOnBoard(page, title);
  const item = page.getByRole("listitem", { name: title });
  await expect(item).toContainText("할 일"); // 기본 상태 todo
  await expect(item.getByRole("link", { name: week.title })).toBeVisible();
});

test("changing the week moves the date into the new week's range", async ({ page, request }) => {
  await seedWeek(request, "2026-12-21");
  const next = await seedWeek(request, "2026-12-28");
  await page.goto("/board?date=2026-12-23");
  const form = page.getByRole("form", { name: "할 일 추가" });
  await form.getByLabel("주간 계획").selectOption({ label: `${next.title} (2026-12-28 ~ 2027-01-03)` });
  await expect(form.getByLabel("날짜")).toHaveValue("2026-12-28");
});

test("date navigation: previous / next day", async ({ page }) => {
  await page.goto("/board?date=2026-12-31");
  await page.getByRole("link", { name: "다음 날" }).click();
  await expect(page).toHaveURL(/date=2027-01-01$/);
  await expect(page.getByRole("heading", { name: "1월 1일 (금)" })).toBeVisible();
  await page.getByRole("link", { name: "이전 날" }).click();
  await expect(page).toHaveURL(/date=2026-12-31$/);
});

test("AC10: cancelling the delete dialog keeps the todo; confirming removes it", async ({ page, request }) => {
  await seedWeek(request);
  const title = `삭제-${uid()}`;
  await page.goto("/board?date=2026-12-22&view=list");
  await addTodoOnBoard(page, title);
  const item = page.getByRole("listitem", { name: title });

  await item.getByRole("button", { name: "삭제" }).click();
  await expect(page.getByRole("dialog")).toContainText(`"${title}" 할 일을 삭제할까요?`);
  await page.getByRole("dialog").getByRole("button", { name: "취소" }).click();
  await page.reload();
  await expect(page.getByRole("listitem", { name: title })).toBeVisible();

  await page.getByRole("listitem", { name: title }).getByRole("button", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "삭제" }).click();
  await expect(page.getByRole("listitem", { name: title })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("listitem", { name: title })).toHaveCount(0);
});

test("AC7 (part): editing status on the week page updates its progress", async ({ page, request }) => {
  const week = await seedWeek(request);
  const [a, b] = [`A-${uid()}`, `B-${uid()}`];
  for (const title of [a, b]) {
    await request.post("/api/todos", { data: { title, date: "2026-12-22", weeklyPlanId: week.id } });
  }

  await page.goto(`/weeks/${week.id}`);
  const bar = page.getByRole("progressbar");
  await expect(bar).toHaveAttribute("aria-valuenow", "0");

  await page.getByRole("listitem", { name: a }).getByRole("button", { name: "수정" }).click();
  const edit = page.getByRole("form", { name: "할 일 수정" });
  await edit.getByLabel("상태").selectOption({ label: "완료" });
  await edit.getByRole("button", { name: "저장" }).click();

  await expect(bar).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("listitem", { name: a })).toContainText("완료");
});

test("adding on the week page, and deleting, both update progress", async ({ page, request }) => {
  const week = await seedWeek(request);
  await page.goto(`/weeks/${week.id}`);
  const title = `주간추가-${uid()}`;
  const form = page.getByRole("form", { name: "할 일 추가" });
  await form.getByLabel("할 일", { exact: true }).fill(title);
  await form.getByLabel("날짜").fill("2026-12-24");
  await form.getByRole("button", { name: "할 일 추가" }).click();

  await expect(page.getByRole("listitem", { name: title })).toContainText("2026-12-24");
  await expect(page.getByText("진행률 0/1")).toBeVisible();

  await page.getByRole("listitem", { name: title }).getByRole("button", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "삭제" }).click();
  await expect(page.getByText("진행률 0/0")).toBeVisible();
});

test("AC4 in the UI: a date outside the week shows the server message", async ({ page, request }) => {
  const week = await seedWeek(request);
  await page.goto("/board?date=2026-12-22");
  const form = page.getByRole("form", { name: "할 일 추가" });
  await page.waitForLoadState("networkidle"); // 하이드레이션 전에 DOM을 바꾸면 React가 불일치 경고를 낸다
  // 다른 테스트가 무작위로 만든 주가 이 날짜를 덮어 기본 선택을 가져갈 수 있으므로 직접 고른다
  await form.getByLabel("주간 계획").selectOption({ label: `${week.title} (2026-12-21 ~ 2026-12-27)` });
  await form.evaluate((f: HTMLFormElement) => (f.noValidate = true)); // 브라우저 min/max 검사 우회
  await form.getByLabel("할 일", { exact: true }).fill(`범위밖-${uid()}`);
  await form.getByLabel("날짜").fill("2026-12-28");
  await form.getByRole("button", { name: "할 일 추가" }).click();
  await expect(form.getByRole("alert")).toHaveText("할 일 날짜는 주간 계획 기간(2026-12-21 ~ 2026-12-27) 안이어야 합니다.");
});

test("a date without any week shows a hint", async ({ page, request }) => {
  await seedWeek(request);
  // 다른 테스트들은 2026년 주간만 만들므로 2025년 날짜는 어떤 주에도 속하지 않는다
  await page.goto("/board?date=2025-03-03");
  await expect(page.getByText("이 날짜를 포함하는 주간 계획이 없습니다.")).toBeVisible();
});
