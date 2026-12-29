import { expect, test } from "@playwright/test";
import { signIn } from "./auth";

// 로그인하지 않은 상태에서 시작한다. 공용 세션(alice)을 로그아웃시키지 않도록 테스트마다 새로 로그인한다.
test.use({ storageState: { cookies: [], origins: [] } });

const uid = () => Math.random().toString(36).slice(2, 8);
const ID = "0".repeat(24);

test("signed-out visitors are redirected to /login and the API answers 401", async ({ page, request }) => {
  for (const path of ["/board?date=2026-12-22", "/todos", "/weeks", `/weeks/${ID}`, "/goals", `/goals/${ID}`]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(307);
    expect(new URL(res.headers().location, "http://localhost").pathname, path).toBe("/login");
  }
  await page.goto("/todos");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();

  expect((await request.get("/api/todos?status=todo")).status()).toBe(401);
  expect((await request.post("/api/goals", { data: { title: "x", year: 2026 } })).status()).toBe(401);
});

test("an invalid session cookie ends on /login without a redirect loop", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "session", value: "made-up", url: baseURL! }]);
  for (const path of ["/board?date=2026-12-22", "/todos", "/weeks", `/weeks/${ID}`, "/goals", `/goals/${ID}`]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login$/);
    await expect(page.getByRole("link", { name: "GitHub로 로그인" })).toBeVisible();
  }
});

test("sign in shows the user; logout ends the session for good", async ({ page, context, request }) => {
  await signIn(page, "bob");
  const account = page.getByRole("group", { name: "내 계정" });
  await expect(account).toContainText("bob");
  // 아바타가 실제로 그려졌는지
  await expect.poll(() => account.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  const session = (await context.cookies()).find((c) => c.name === "session")!;
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  const asBob = { headers: { cookie: `session=${session.value}` } };
  expect((await request.get("/api/goals", asBob)).status()).toBe(200);

  await account.getByRole("button", { name: "로그아웃" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(account).not.toContainText("bob");
  expect((await context.cookies()).find((c) => c.name === "session")).toBeUndefined();
  expect((await request.get("/api/goals", asBob)).status()).toBe(401); // 복사해 둔 쿠키도 못 쓴다

  await page.goto("/board?date=2026-12-22");
  await expect(page).toHaveURL(/\/login$/);
});

test("cancelling on GitHub returns to /login with a message", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "GitHub로 로그인" }).click();
  await page.getByRole("link", { name: "cancel" }).click();
  await expect(page).toHaveURL(/\/login\?error=denied$/);
  await expect(page.getByText("GitHub 로그인을 취소했습니다.")).toBeVisible();
});

test("users see only their own todos", async ({ browser, baseURL }) => {
  const open = async (user: "alice" | "bob") => {
    const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await signIn(page, user);
    return page;
  };
  const [alice, bob] = [await open("alice"), await open("bob")];
  const title = `비밀-${uid()}`;
  const post = async (path: string, data: unknown) => {
    const res = await alice.request.post(path, { data });
    expect(res.status()).toBe(201);
    return res.json();
  };
  const goal = await post("/api/goals", { title: `목표-${uid()}`, year: 2026 });
  const week = await post("/api/weeks", { title: `주-${uid()}`, startDate: "2026-12-21", yearGoalId: goal.id });
  await post("/api/todos", { title, date: "2026-12-22", weeklyPlanId: week.id });

  await alice.goto(`/todos?weekId=${week.id}`);
  await expect(alice.getByRole("listitem", { name: title })).toBeVisible();

  await bob.goto("/todos");
  await expect(bob.getByRole("status").filter({ hasText: /^\d+개$/ })).toHaveText("0개");
  await expect(bob.getByText(title)).toHaveCount(0);
  await bob.goto(`/weeks/${week.id}`);
  await expect(bob.getByText("찾을 수 없는 페이지입니다")).toBeVisible();

  await alice.context().close();
  await bob.context().close();
});
