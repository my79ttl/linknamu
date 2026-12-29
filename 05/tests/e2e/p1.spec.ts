import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";

// 테스트들이 같은 DB를 함께 쓰므로 이름에 고유 꼬리표를 붙인다.
const uid = () => Math.random().toString(36).slice(2, 8);

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** 다른 테스트와 겹치지 않도록 2026년 안의 무작위 시작일 (월요일 정렬은 필요 없음, 전제 A5) */
function randomStart(): string {
  return iso(new Date(Date.UTC(2026, 0, 1 + Math.floor(Math.random() * 340))));
}

const addDays = (date: string, days: number) => iso(new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000));

async function post<T = { id: string }>(request: APIRequestContext, path: string, data: unknown): Promise<T> {
  const res = await request.post(path, { data });
  expect(res.ok(), `${path} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

async function seedGoal(request: APIRequestContext, title = `목표-${uid()}`, year = 2026) {
  return post<{ id: string; title: string }>(request, "/api/goals", { title, year });
}

async function seedWeek(request: APIRequestContext, goalId: string, startDate: string, title = `주-${uid()}`) {
  return post<{ id: string; title: string; startDate: string }>(request, "/api/weeks", {
    title,
    startDate,
    yearGoalId: goalId,
  });
}

async function seedTodo(request: APIRequestContext, weekId: string, date: string, title = `할일-${uid()}`) {
  return post<{ id: string; title: string }>(request, "/api/todos", { title, date, weeklyPlanId: weekId });
}

async function setStatus(request: APIRequestContext, id: string, status: string) {
  expect((await request.patch(`/api/todos/${id}/status`, { data: { status } })).ok()).toBeTruthy();
}

// ---------- 1년 목표 진행률 ----------

test("AC-P1-3: goal progress updates on /goals and /goals/[id] after a status change", async ({ page, request }) => {
  const goal = await seedGoal(request);
  const start = randomStart();
  const a = await seedWeek(request, goal.id, start);
  await seedWeek(request, goal.id, addDays(start, 7)); // 할 일 없는 주 → 수치에 영향 없음 (B1)
  const t1 = await seedTodo(request, a.id, start);
  await seedTodo(request, a.id, start);

  const goalBar = (name: string) =>
    page.getByRole("article", { name }).getByRole("progressbar", { name: "목표 진행률" });

  await page.goto("/goals");
  await expect(goalBar(goal.title)).toHaveAttribute("aria-valuenow", "0");

  await setStatus(request, t1.id, "done"); // 완료 1 / 전체 2 → 50%, 빈 주는 영향 없음

  await page.goto("/goals");
  await expect(goalBar(goal.title)).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("article", { name: goal.title })).toContainText("완료 1 / 전체 2");

  await page.goto(`/goals/${goal.id}`);
  await expect(goalBar(goal.title)).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("article", { name: goal.title })).toContainText("완료 1 / 전체 2");
});

// ---------- 필터 ----------

test("AC-P1-6: status filter from the URL is selected, applied, and survives reload", async ({ page, request }) => {
  const goal = await seedGoal(request);
  const start = randomStart();
  const week = await seedWeek(request, goal.id, start);
  const doing = await seedTodo(request, week.id, start, `진행-${uid()}`);
  const waiting = await seedTodo(request, week.id, start, `대기-${uid()}`);
  await setStatus(request, doing.id, "doing");

  // 다른 테스트의 할 일과 섞이지 않도록 목표로도 좁힌다
  await page.goto(`/todos?status=doing&goalId=${goal.id}`);
  const filters = page.getByRole("form", { name: "할 일 필터" });
  const results = page.getByRole("region", { name: "필터 결과" });
  await expect(filters.getByLabel("상태")).toHaveValue("doing");
  await expect(filters.getByLabel("상태").locator("option:checked")).toHaveText("진행 중");
  await expect(results.getByText(doing.title, { exact: true })).toBeVisible();
  await expect(results.getByText(waiting.title, { exact: true })).toHaveCount(0);
  await expect(results.getByRole("status")).toHaveText("1개");

  await page.reload();
  await expect(filters.getByLabel("상태")).toHaveValue("doing");
  await expect(results.getByText(waiting.title, { exact: true })).toHaveCount(0);

  // 화면에서 상태를 "전체"로 바꾸면 URL과 결과가 함께 바뀐다
  await page.waitForLoadState("networkidle");
  await filters.getByLabel("상태").selectOption("");
  await expect(page).toHaveURL(`/todos?goalId=${goal.id}`);
  await expect(results.getByText(waiting.title, { exact: true })).toBeVisible();
  await expect(results.getByRole("status")).toHaveText("2개");
});

test("AC-P1-7: choosing a goal narrows the week options to that goal", async ({ page, request }) => {
  const [g1, g2] = [await seedGoal(request), await seedGoal(request)];
  const start = randomStart();
  const w1 = await seedWeek(request, g1.id, start);
  const w2 = await seedWeek(request, g2.id, start);
  await seedTodo(request, w1.id, start);

  await page.goto("/todos");
  await page.waitForLoadState("networkidle");
  const filters = page.getByRole("form", { name: "할 일 필터" });
  const weekSelect = filters.getByLabel("주간 계획");
  await expect(weekSelect.locator("option", { hasText: w2.title })).toHaveCount(1);

  await filters.getByLabel("1년 목표").selectOption({ label: `2026 · ${g1.title}` });
  await expect(page).toHaveURL(`/todos?goalId=${g1.id}`);
  await expect(weekSelect.locator("option", { hasText: w1.title })).toHaveCount(1);
  await expect(weekSelect.locator("option", { hasText: w2.title })).toHaveCount(0);

  // 주를 고른 뒤 다른 목표로 바꾸면 맞지 않는 주 선택이 풀린다
  await weekSelect.selectOption({ label: `${w1.title} (${w1.startDate} ~ ${addDays(w1.startDate, 6)})` });
  await expect(page).toHaveURL(`/todos?goalId=${g1.id}&weekId=${w1.id}`);
  await filters.getByLabel("1년 목표").selectOption({ label: `2026 · ${g2.title}` });
  await expect(page).toHaveURL(`/todos?goalId=${g2.id}`);
  await expect(page.getByRole("region", { name: "필터 결과" }).getByRole("status")).toHaveText("0개");

  await page.getByRole("link", { name: "필터 초기화" }).click();
  await expect(page).toHaveURL("/todos");
});

// ---------- 미완료 할 일 이월 ----------

test("AC-P1-11: carry over asks first; cancel keeps todos, confirm moves them", async ({ page, request }, testInfo) => {
  // 기본 대상은 전체 주간 계획 중에서 고르므로, 다른 테스트가 쓰지 않는 연도를 프로젝트별로 쓴다
  // (2025는 todos.spec의 "주간 계획 없는 날짜" 테스트가, 2030 이후는 보드 순서 테스트가 쓴다)
  const year = testInfo.project.name === "mobile" ? 2029 : 2028;
  const goal = await seedGoal(request, undefined, year);
  const start = iso(new Date(Date.UTC(year, 0, 1 + Math.floor(Math.random() * 340))));
  const source = await seedWeek(request, goal.id, start);
  const next = await seedWeek(request, goal.id, addDays(start, 7));
  const open = await seedTodo(request, source.id, addDays(start, 2), `남은-${uid()}`);
  const finished = await seedTodo(request, source.id, start, `끝난-${uid()}`);
  await setStatus(request, finished.id, "done");

  await page.goto(`/weeks/${source.id}`);
  await page.waitForLoadState("networkidle");
  const area = page.getByRole("region", { name: "미완료 할 일 이월" });
  const list = page.getByRole("region", { name: "이 주의 할 일" });
  // 기본 대상 = 이 주가 끝난 뒤 가장 먼저 시작하는 같은 목표의 주 (B6)
  await expect(area.getByLabel("옮길 주간 계획")).toHaveValue(next.id);

  await area.getByRole("button", { name: "미완료 1개 이월" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("옮긴 할 일은 이 주에 '이월'로 남습니다.");
  await expect(dialog).not.toContainText("목표로 옮겨집니다");
  await dialog.getByRole("button", { name: "취소" }).click();
  await expect(dialog).toBeHidden();
  await expect(list.getByText(open.title, { exact: true })).toBeVisible();

  await area.getByRole("button", { name: "미완료 1개 이월" }).click();
  await dialog.getByRole("button", { name: "이월" }).click();
  await expect(page.getByRole("status").filter({ hasText: `1개를 "${next.title}" 주로 옮겼습니다.` })).toBeVisible();
  await expect(list.getByText(open.title, { exact: true })).toHaveCount(0);
  await expect(list.getByText(finished.title, { exact: true })).toBeVisible();
  await expect(area).toHaveCount(0); // 남은 미완료가 없으면 영역을 숨긴다
  // 옮긴 할 일은 이 주에 이월로 남는다: 완료 1 / 계획 2 (B4)
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("article", { name: source.title })).toContainText("완료 1 / 계획 2 (이월 1)");

  // 다음 주에 같은 요일 간격으로 들어갔다
  await page.goto(`/weeks/${next.id}`);
  const moved = page.getByRole("region", { name: "이 주의 할 일" }).getByRole("listitem").filter({ hasText: open.title });
  await expect(moved).toBeVisible();
});

/**
 * 이월 테스트용: 기본 대상은 같은 목표에서만 고르므로 목표는 테스트마다 새로 만든다.
 * 날짜 보드를 쓰는 다른 테스트(2026년 무작위 주)의 기간과 겹치지 않도록 2027년, 시작일 + 14일이 그해 안에 있도록.
 * (2027-01-01 근처는 todos.spec이 2026-12-28 주로 쓴다)
 */
const CARRY_YEAR = 2027;
const carryStart = () => iso(new Date(Date.UTC(CARRY_YEAR, 0, 10 + Math.floor(Math.random() * 320))));

test("AC-P1-18/19: same-goal week is the default; another goal's week shows a warning", async ({ page, request }) => {
  const [goal, other] = [await seedGoal(request, undefined, CARRY_YEAR), await seedGoal(request, undefined, CARRY_YEAR)];
  const start = carryStart();
  const source = await seedWeek(request, goal.id, start);
  const otherWeek = await seedWeek(request, other.id, addDays(start, 7)); // 더 빠르지만 다른 목표
  const sameWeek = await seedWeek(request, goal.id, addDays(start, 14));
  await seedTodo(request, source.id, start);

  await page.goto(`/weeks/${source.id}`);
  await page.waitForLoadState("networkidle");
  const area = page.getByRole("region", { name: "미완료 할 일 이월" });
  const select = area.getByLabel("옮길 주간 계획");
  await expect(select).toHaveValue(sameWeek.id);
  // 항목마다 목표 이름
  await expect(select.locator("option", { hasText: otherWeek.title })).toContainText(other.title);
  await expect(select.locator("option", { hasText: sameWeek.title })).toContainText(goal.title);

  // 같은 목표 → 경고 없음
  const dialog = page.getByRole("dialog");
  await area.getByRole("button", { name: "미완료 1개 이월" }).click();
  await expect(dialog).toContainText("옮긴 할 일은 이 주에 '이월'로 남습니다.");
  await expect(dialog).not.toContainText("목표로 옮겨집니다");
  await dialog.getByRole("button", { name: "취소" }).click();

  // 다른 목표 → 목표 이름이 든 경고
  await select.selectOption(otherWeek.id);
  await area.getByRole("button", { name: "미완료 1개 이월" }).click();
  await expect(dialog).toContainText(`할 일 1개가 '${other.title}' 목표로 옮겨집니다.`);
  await dialog.getByRole("button", { name: "취소" }).click();
  await expect(dialog).toBeHidden();
});

test("AC-P1-18: without a later week of the same goal nothing is selected and the button waits", async ({
  page,
  request,
}) => {
  const [goal, other] = [await seedGoal(request, undefined, CARRY_YEAR), await seedGoal(request, undefined, CARRY_YEAR)];
  const start = carryStart();
  const source = await seedWeek(request, goal.id, start);
  const otherWeek = await seedWeek(request, other.id, addDays(start, 7));
  await seedTodo(request, source.id, start);

  await page.goto(`/weeks/${source.id}`);
  await page.waitForLoadState("networkidle");
  const area = page.getByRole("region", { name: "미완료 할 일 이월" });
  const select = area.getByLabel("옮길 주간 계획");
  const button = area.getByRole("button", { name: "미완료 1개 이월" });
  await expect(select).toHaveValue("");
  await expect(select.locator("option:checked")).toHaveText("주를 선택하세요");
  await expect(button).toBeDisabled();

  await select.selectOption(otherWeek.id);
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByRole("dialog")).toContainText(`할 일 1개가 '${other.title}' 목표로 옮겨집니다.`);
});

test("AC-P1-20: undo in the toast brings the todos back to this week", async ({ page, request }) => {
  const goal = await seedGoal(request, undefined, CARRY_YEAR);
  const start = carryStart();
  const source = await seedWeek(request, goal.id, start);
  const next = await seedWeek(request, goal.id, addDays(start, 7));
  const open = await seedTodo(request, source.id, addDays(start, 3), `남은-${uid()}`);

  await page.goto(`/weeks/${source.id}`);
  await page.waitForLoadState("networkidle");
  const area = page.getByRole("region", { name: "미완료 할 일 이월" });
  const list = page.getByRole("region", { name: "이 주의 할 일" });
  await expect(area.getByLabel("옮길 주간 계획")).toHaveValue(next.id);
  await area.getByRole("button", { name: "미완료 1개 이월" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "이월" }).click();

  const toast = page.getByRole("status").filter({ hasText: `1개를 "${next.title}" 주로 옮겼습니다.` });
  await expect(toast).toBeVisible();
  await expect(list.getByText(open.title, { exact: true })).toHaveCount(0);

  await toast.getByRole("button", { name: "실행 취소" }).click();
  await expect(page.getByRole("status").filter({ hasText: "1개를 이 주로 되돌렸습니다." })).toBeVisible();
  await expect(list.getByText(open.title, { exact: true })).toBeVisible();
  await expect(area).toBeVisible();

  const saved = await (await request.get(`/api/todos/${open.id}`)).json();
  expect(saved).toMatchObject({ weeklyPlanId: source.id, date: addDays(start, 3) });
  expect(saved.carriedFromWeekIds).toBeUndefined();
});

test("carry over is disabled with a hint when no later week exists", async ({ page, request }) => {
  // 허용되는 마지막 연도(2100)의 마지막 주: 이보다 늦게 시작하는 주는 있을 수 없다
  const goal = await seedGoal(request, undefined, 2100);
  const start = "2100-12-25";
  const week = await seedWeek(request, goal.id, start);
  await seedTodo(request, week.id, start);

  await page.goto(`/weeks/${week.id}`);
  const area = page.getByRole("region", { name: "미완료 할 일 이월" });
  await expect(area).toContainText("다음 주간 계획을 먼저 만드세요");
  await expect(area.getByRole("button", { name: "미완료 1개 이월" })).toBeDisabled();
});

// ---------- 같은 컬럼 순서 변경 ----------

const column = (page: Page, label: "할 일" | "진행 중" | "완료") =>
  page.getByRole("region", { name: `${label} 컬럼` });

/** 컬럼 안 카드 제목을 보이는 순서대로 */
async function titlesIn(col: Locator): Promise<string[]> {
  return col.getByRole("button").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""));
}

/**
 * 카드를 끌어 target 카드의 위쪽 1/4 지점(그 카드 자리)에 놓는다.
 * 화면 가장자리 근처에서는 dnd-kit이 페이지를 자동 스크롤하므로(모바일에서 컬럼이 세로로 쌓임),
 * 스크롤이 멈출 때까지 target을 다시 재서 따라간다. 스크롤이 없으면 다시 재지 않는다:
 * 같은 컬럼에서는 target 카드가 비켜 서며 움직이므로 그 움직임을 따라가면 안 된다.
 */
async function dragOnto(page: Page, card: Locator, target: Locator) {
  const from = (await card.boundingBox())!;
  const [fx, fy] = [from.x + from.width / 2, from.y + from.height / 2];
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  await page.mouse.move(fx + 10, fy + 10, { steps: 5 });

  const scrollY = () => page.evaluate(() => window.scrollY);
  for (let i = 0; i < 20; i++) {
    const before = await scrollY();
    const to = (await target.boundingBox())!;
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 4, { steps: i === 0 ? 20 : 3 });
    await page.waitForTimeout(150);
    if ((await scrollY()) === before) break;
  }
  await page.mouse.up();
}

/**
 * 다른 테스트와 같은 날짜 보드를 쓰지 않도록 다른 테스트가 쓰지 않는 연도(2030–2099)의 무작위 날짜에
 * 주 하나와 할 일 여러 개. 컬럼 안 순서를 확인하므로 같은 날짜의 남의 할 일이 섞이면 안 된다.
 */
async function seedBoard(request: APIRequestContext, titles: string[]) {
  const year = 2030 + Math.floor(Math.random() * 70);
  const goal = await seedGoal(request, undefined, year);
  const start = iso(new Date(Date.UTC(year, 0, 1 + Math.floor(Math.random() * 350))));
  const week = await seedWeek(request, goal.id, start);
  const date = addDays(start, 1);
  const todos = [];
  for (const title of titles) todos.push(await seedTodo(request, week.id, date, title));
  return { date, todos };
}

async function openBoard(page: Page, date: string) {
  await page.goto(`/board?date=${date}`);
  await page.waitForLoadState("networkidle"); // 하이드레이션이 끝나야 드래그가 동작한다
}

test("AC-P1-12: dragging C to the top of its column saves C, A, B", async ({ page, request }) => {
  const [a, b, c] = [`A-${uid()}`, `B-${uid()}`, `C-${uid()}`];
  const { date } = await seedBoard(request, [a, b, c]);
  await openBoard(page, date);
  const todo = column(page, "할 일");
  await expect.poll(() => titlesIn(todo)).toEqual([a, b, c]);

  await dragOnto(page, todo.getByRole("button", { name: c }), todo.getByRole("button", { name: a }));
  await expect.poll(() => titlesIn(todo)).toEqual([c, a, b]);
  await expect(todo.getByRole("button", { name: c })).toHaveAttribute("aria-busy", "false");

  await page.reload();
  await expect.poll(() => titlesIn(todo)).toEqual([c, a, b]);
});

test("AC-P1-13: dropping a todo card on the second done card puts it second in done", async ({ page, request }) => {
  const [x, y, m] = [`X-${uid()}`, `Y-${uid()}`, `M-${uid()}`];
  const { date, todos } = await seedBoard(request, [x, y, m]);
  await setStatus(request, todos[0].id, "done");
  await setStatus(request, todos[1].id, "done");
  await openBoard(page, date);
  const done = column(page, "완료");
  await expect.poll(() => titlesIn(done)).toEqual([x, y]);

  await dragOnto(page, column(page, "할 일").getByRole("button", { name: m }), done.getByRole("button", { name: y }));
  await expect.poll(() => titlesIn(done)).toEqual([x, m, y]);
  await expect(done.getByRole("button", { name: m })).toHaveAttribute("aria-busy", "false");

  await page.reload();
  await expect.poll(() => titlesIn(done)).toEqual([x, m, y]);
  await expect.poll(() => titlesIn(column(page, "할 일"))).toEqual([]);
  const saved = await (await request.get(`/api/todos/${todos[2].id}`)).json();
  expect(saved.status).toBe("done");
});

test("AC-P1-14: when saving the order fails, the column returns to its order with an error", async ({ page, request }) => {
  const [a, b, c] = [`A-${uid()}`, `B-${uid()}`, `C-${uid()}`];
  const { date } = await seedBoard(request, [a, b, c]);
  await page.route("**/api/todos/*/move", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "서버 오류가 발생했습니다." }) }),
  );
  await openBoard(page, date);
  const todo = column(page, "할 일");

  await dragOnto(page, todo.getByRole("button", { name: c }), todo.getByRole("button", { name: a }));
  await expect(page.getByRole("alert").filter({ hasText: "순서를 저장하지 못해 되돌렸습니다." })).toBeVisible();
  await expect.poll(() => titlesIn(todo)).toEqual([a, b, c]);

  await page.unroute("**/api/todos/*/move");
  await page.reload();
  await expect.poll(() => titlesIn(todo)).toEqual([a, b, c]);
});

test("keyboard: pick up with Space, move up with arrows, drop with Space", async ({ page, request }) => {
  const [a, b, c] = [`A-${uid()}`, `B-${uid()}`, `C-${uid()}`];
  const { date } = await seedBoard(request, [a, b, c]);
  await openBoard(page, date);
  const todo = column(page, "할 일");
  const live = page.locator("[id^=DndLiveRegion]"); // dnd-kit 스크린 리더 안내 영역

  // 사람처럼 키 사이에 틈을 둔다: dnd-kit은 키마다 위치를 다시 잰 뒤 다음 키를 처리한다
  const press = async (key: string) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(200);
  };
  await todo.getByRole("button", { name: c }).focus();
  await press("Space");
  await press("ArrowUp");
  await expect(live).toContainText("할 일 컬럼 2번째 자리 위에 있습니다");
  await press("ArrowUp");
  await expect(live).toContainText("할 일 컬럼 1번째 자리 위에 있습니다");
  await press("Space");
  await expect(live).toContainText("할 일 컬럼 1번째 자리에 놓았습니다");

  await expect.poll(() => titlesIn(todo)).toEqual([c, a, b]);
  await expect(todo.getByRole("button", { name: c })).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect.poll(() => titlesIn(todo)).toEqual([c, a, b]);
});

test("dropping on the column header (not a card) puts the card at the nearest slot, not the end", async ({ page, request }) => {
  const [a, b, c] = [`A-${uid()}`, `B-${uid()}`, `C-${uid()}`];
  const { date } = await seedBoard(request, [a, b, c]);
  await openBoard(page, date);
  const todo = column(page, "할 일");

  await dragOnto(page, todo.getByRole("button", { name: c }), todo.getByRole("heading"));
  await expect.poll(() => titlesIn(todo)).toEqual([c, a, b]);
  await expect(todo.getByRole("button", { name: c })).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect.poll(() => titlesIn(todo)).toEqual([c, a, b]);
});

test("saves go one at a time; when one fails, the moves queued behind it are dropped too", async ({ page, request }) => {
  const [p, q, r] = [`P-${uid()}`, `Q-${uid()}`, `R-${uid()}`];
  const { date, todos } = await seedBoard(request, [p, q, r]);
  const sent: string[] = [];
  await page.route("**/api/todos/*/move", async (route) => {
    const id = route.request().url().split("/").at(-2)!;
    sent.push(id);
    await new Promise((res) => setTimeout(res, 3000)); // 두 번째 드래그가 끝날 때까지 첫 저장이 진행 중이도록
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "서버 오류" }) });
  });
  await openBoard(page, date);

  await dragOnto(page, column(page, "할 일").getByRole("button", { name: p }), column(page, "완료").getByRole("heading"));
  await expect(column(page, "완료").getByRole("button", { name: p })).toBeVisible();
  // P 저장이 진행 중일 때 Q를 끌어 놓는다 (대기열에 들어감)
  await dragOnto(page, column(page, "할 일").getByRole("button", { name: q }), column(page, "진행 중").getByRole("heading"));
  await expect(column(page, "진행 중").getByRole("button", { name: q })).toHaveAttribute("aria-busy", "true");
  expect(sent).toEqual([todos[0].id]); // 첫 저장이 끝나기 전에 Q는 대기 중

  await expect(page.getByRole("alert").filter({ hasText: "상태를 저장하지 못해 되돌렸습니다." })).toBeVisible({
    timeout: 10_000,
  });
  await expect.poll(() => titlesIn(column(page, "할 일"))).toEqual([p, q, r]);
  await expect(column(page, "할 일").getByRole("button", { name: q })).toHaveAttribute("aria-busy", "false");
  expect(sent).toEqual([todos[0].id]); // Q의 요청은 보내지 않았다
});

// ---------- 할 일이 있는 주간 계획 수정·삭제 ----------

test("changing the start date of a week with todos moves the todos too", async ({ page, request }) => {
  const goal = await seedGoal(request);
  const week = await seedWeek(request, goal.id, "2026-06-01");
  const todo = await seedTodo(request, week.id, "2026-06-03");

  await page.goto(`/weeks/${week.id}`);
  const card = page.getByRole("article", { name: week.title });
  await card.getByRole("button", { name: "수정" }).click();
  const form = page.getByRole("form", { name: "주간 계획 수정" });
  await form.getByLabel("시작일").fill("2026-06-08");
  await expect(form).toContainText("연결된 할 일 1개의 날짜도");
  await form.getByRole("button", { name: "저장" }).click();

  await expect(card).toContainText("2026-06-08 ~ 2026-06-14");
  const moved = await (await request.get(`/api/todos/${todo.id}`)).json();
  expect(moved.date).toBe("2026-06-10");
});

for (const where of ["weeks", "week detail", "goal detail"] as const) {
  test(`deleting a week with todos moves them to the chosen week (${where})`, async ({ page, request }) => {
    const goal = await seedGoal(request);
    const otherGoal = await seedGoal(request);
    const week = await seedWeek(request, goal.id, "2026-06-01");
    const other = await seedWeek(request, otherGoal.id, "2026-06-15");
    const todo = await seedTodo(request, week.id, "2026-06-03");

    await page.goto({ weeks: "/weeks", "week detail": `/weeks/${week.id}`, "goal detail": `/goals/${goal.id}` }[where]);
    const card = page.getByRole("article", { name: week.title });
    await card.getByRole("button", { name: "삭제" }).click();
    const dialog = page.getByRole("dialog");
    // 같은 목표의 다음 주가 없으므로 직접 골라야 한다
    await expect(dialog.getByRole("button", { name: "삭제" })).toBeDisabled();
    await dialog.getByLabel("할 일을 옮길 주간 계획").selectOption(other.id);
    await expect(dialog).toContainText(`'${otherGoal.title}' 목표로 옮겨집니다`);
    await dialog.getByRole("button", { name: "삭제" }).click();

    await expect(card).toHaveCount(0);
    expect((await request.get(`/api/weeks/${week.id}`)).status()).toBe(404);
    const moved = await (await request.get(`/api/todos/${todo.id}`)).json();
    expect(moved).toMatchObject({ weeklyPlanId: other.id, date: "2026-06-17" });
  });
}
