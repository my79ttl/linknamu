import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";

const uid = () => Math.random().toString(36).slice(2, 8);

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * 테스트마다 자기 주간 계획과 할 일 하나를 API로 만든다.
 * 병렬로 도는 다른 테스트와 같은 날짜 보드를 쓰지 않도록 2026년 안에서 날짜를 무작위로 고른다.
 */
async function seed(request: APIRequestContext) {
  const start = new Date(Date.UTC(2026, 0, 1 + Math.floor(Math.random() * 350)));
  const startDate = iso(start);
  const date = iso(new Date(start.getTime() + 86_400_000)); // 시작일 다음 날
  const goal = await (await request.post("/api/goals", { data: { title: `목표-${uid()}`, year: 2026 } })).json();
  const week = await (
    await request.post("/api/weeks", { data: { title: `주-${uid()}`, startDate, yearGoalId: goal.id } })
  ).json();
  const title = `카드-${uid()}`;
  const todo = await (
    await request.post("/api/todos", { data: { title, date, weeklyPlanId: week.id } })
  ).json();
  return { week, todo, title, date };
}

/** 보드 카드는 끌 수 있는 버튼 역할이다 (dnd-kit) */
const column = (page: Page, label: "할 일" | "진행 중" | "완료") =>
  page.getByRole("region", { name: `${label} 컬럼` });

/** 마우스로 카드를 끌어 컬럼에 놓는다 (dnd-kit MouseSensor: 5px 이상 움직여야 시작) */
async function drag(page: Page, card: Locator, target: Locator) {
  const from = (await card.boundingBox())!;
  const to = (await target.boundingBox())!;
  const [fx, fy] = [from.x + from.width / 2, from.y + from.height / 2];
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  await page.mouse.move(fx + 10, fy + 10, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await page.mouse.up();
}

async function openBoard(page: Page, date: string) {
  await page.goto(`/board?date=${date}`);
  await page.waitForLoadState("networkidle"); // 하이드레이션이 끝나야 드래그가 동작한다
}

test("AC8: dragging todo → done saves immediately and survives reload", async ({ page, request }) => {
  const { title, todo, date } = await seed(request);
  await openBoard(page, date);
  const card = page.getByRole("button", { name: title });
  await expect(column(page, "할 일").getByRole("button", { name: title })).toBeVisible();

  await drag(page, card, column(page, "완료"));
  await expect(column(page, "완료").getByRole("button", { name: title })).toBeVisible();

  // 저장이 끝날 때까지 기다린 뒤(저장 중 표시가 사라짐) 새로고침
  await expect(column(page, "완료").getByRole("button", { name: title })).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(column(page, "완료").getByRole("button", { name: title })).toBeVisible();

  const saved = await (await request.get(`/api/todos/${todo.id}`)).json();
  expect(saved.status).toBe("done");
});

test("AC9: when saving fails, the card returns to its column and an error is shown", async ({ page, request }) => {
  const { title, todo, date } = await seed(request);
  await page.route("**/api/todos/*/move", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "서버 오류가 발생했습니다." }) }),
  );
  await openBoard(page, date);

  await drag(page, page.getByRole("button", { name: title }), column(page, "진행 중"));

  // Next의 경로 안내 영역도 role="alert"라 문구로 좁힌다
  await expect(page.getByRole("alert").filter({ hasText: "상태를 저장하지 못해 되돌렸습니다." })).toBeVisible();
  await expect(column(page, "할 일").getByRole("button", { name: title })).toBeVisible();
  await expect(column(page, "진행 중").getByRole("button", { name: title })).toHaveCount(0);

  const saved = await (await request.get(`/api/todos/${todo.id}`)).json();
  expect(saved.status).toBe("todo");
});

test("dropping in the same column sends no request", async ({ page, request }) => {
  const { title, date } = await seed(request);
  let calls = 0;
  await page.route("**/api/todos/*/move", (route) => {
    calls++;
    return route.continue();
  });
  await openBoard(page, date);
  await drag(page, page.getByRole("button", { name: title }), column(page, "할 일"));
  await expect(column(page, "할 일").getByRole("button", { name: title })).toBeVisible();
  expect(calls).toBe(0);
});

test("AC7: moving a card to done updates the weekly progress", async ({ page, request }) => {
  const { title, week, date } = await seed(request);
  await openBoard(page, date);
  await drag(page, page.getByRole("button", { name: title }), column(page, "완료"));
  await expect(column(page, "완료").getByRole("button", { name: title })).toHaveAttribute("aria-busy", "false");

  await page.goto(`/weeks/${week.id}`);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
});

test("view toggle switches between board and list", async ({ page, request }) => {
  const { title, date } = await seed(request);
  await openBoard(page, date);
  await expect(column(page, "할 일")).toBeVisible();

  await page.getByRole("navigation", { name: "보기 방식" }).getByRole("link", { name: "목록" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${date}&view=list$`));
  await expect(page.getByRole("listitem", { name: title }).getByRole("button", { name: "수정" })).toBeVisible();
  await expect(column(page, "할 일")).toHaveCount(0);
});

test("AC12: all three columns are reachable without horizontal scrolling", async ({ page, request }) => {
  const { date } = await seed(request);
  await openBoard(page, date);
  const width = page.viewportSize()!.width;
  for (const label of ["할 일", "진행 중", "완료"] as const) {
    const col = column(page, label);
    await col.scrollIntoViewIfNeeded();
    await expect(col).toBeInViewport();
    const box = (await col.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(width);
});

test("a slow save keeps its card in place while another card's save refreshes the board", async ({ page, request }) => {
  const { title: slow, todo: slowTodo, week, date } = await seed(request);
  const fast = `빠름-${uid()}`;
  const fastTodo = await (await request.post("/api/todos", { data: { title: fast, date, weeklyPlanId: week.id } })).json();

  // 저장은 놓은 순서대로 하나씩 간다 (P1). fast를 먼저 놓고 그 저장을 잠깐 늦춰,
  // fast 저장 뒤 새로고침이 slow 저장 중에 도착하게 만든다.
  await page.route(`**/api/todos/${fastTodo.id}/move`, async (route) => {
    await new Promise((r) => setTimeout(r, 400));
    await route.continue();
  });
  await page.route(`**/api/todos/${slowTodo.id}/move`, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await openBoard(page, date);

  await drag(page, page.getByRole("button", { name: fast }), column(page, "진행 중"));
  await drag(page, page.getByRole("button", { name: slow }), column(page, "완료"));

  // fast 저장이 끝나 보드가 새로 그려진 뒤에도 slow는 (아직 저장 중이지만) 완료 컬럼에 남아 있어야 한다
  await expect(column(page, "진행 중").getByRole("button", { name: fast })).toHaveAttribute("aria-busy", "false");
  await expect(column(page, "완료").getByRole("button", { name: slow })).toHaveAttribute("aria-busy", "true");

  // slow 저장이 끝나도 그대로
  await expect(column(page, "완료").getByRole("button", { name: slow })).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(column(page, "완료").getByRole("button", { name: slow })).toBeVisible();
  await expect(column(page, "진행 중").getByRole("button", { name: fast })).toBeVisible();
});
