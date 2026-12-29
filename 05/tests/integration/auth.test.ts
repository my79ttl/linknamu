import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
import * as goalItem from "@/app/api/goals/[id]/route";
import * as goalList from "@/app/api/goals/route";
import * as todoMove from "@/app/api/todos/[id]/move/route";
import * as todoItem from "@/app/api/todos/[id]/route";
import * as todoStatus from "@/app/api/todos/[id]/status/route";
import * as todoList from "@/app/api/todos/route";
import * as carryOver from "@/app/api/weeks/[id]/carry-over/route";
import * as carryOverUndo from "@/app/api/weeks/[id]/carry-over/undo/route";
import * as weekItem from "@/app/api/weeks/[id]/route";
import * as weekList from "@/app/api/weeks/route";
import * as login from "@/app/auth/github/route";
import * as callback from "@/app/auth/github/callback/route";
import * as logout from "@/app/auth/logout/route";
import { getDb } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { migrateUserId } from "../../scripts/migrate-user-id.mjs";
import { cookieJar } from "./cookieJar";
import { ctx, read, req, setupMemoryDb, signInAs } from "./helpers";

setupMemoryDb();

const sha256 = (v: string, enc: "hex" | "base64url") => createHash("sha256").update(v).digest(enc);
const db = () => getDb();
const location = (res: Response) => res.headers.get("location");

type Handler = (r: ReturnType<typeof req>, c: ReturnType<typeof ctx>) => Promise<Response>;

/** 모든 데이터 API. 본문은 형식이 맞는 값으로 채워, 막히는 이유가 권한뿐이게 한다. */
function endpoints(ids: { goal: string; week: string; week2: string; todo: string }) {
  const { goal, week, week2, todo } = ids;
  const call = (h: unknown, method: string, id: string, body?: unknown, query = "") =>
    (h as Handler)(req(method, `/x${query}`, body), ctx(id));
  return {
    list: {
      "GET goals": () => goalList.GET(),
      "GET weeks": () => weekList.GET(req("GET", "/api/weeks")),
      "GET weeks?goalId": () => weekList.GET(req("GET", `/api/weeks?goalId=${goal}`)),
      "GET todos?date": () => todoList.GET(req("GET", "/api/todos?date=2026-12-22")),
      "GET todos?weekId": () => todoList.GET(req("GET", `/api/todos?weekId=${week}`)),
      "GET todos?goalId": () => todoList.GET(req("GET", `/api/todos?goalId=${goal}`)),
      "GET todos?status": () => todoList.GET(req("GET", "/api/todos?status=todo")),
    },
    item: {
      "GET goal": () => call(goalItem.GET, "GET", goal),
      "PATCH goal": () => call(goalItem.PATCH, "PATCH", goal, { title: "탈취" }),
      "DELETE goal": () => call(goalItem.DELETE, "DELETE", goal),
      "GET week": () => call(weekItem.GET, "GET", week),
      "PATCH week": () => call(weekItem.PATCH, "PATCH", week, { title: "탈취" }),
      "DELETE week": () => call(weekItem.DELETE, "DELETE", week, undefined, `?moveTo=${week2}`),
      "POST carry-over": () => call(carryOver.POST, "POST", week, { targetWeekId: week2 }),
      "POST undo": () =>
        call(carryOverUndo.POST, "POST", week, {
          targetWeekId: week2,
          items: [{ id: todo, date: "2026-12-22", order: 1 }],
        }),
      "GET todo": () => call(todoItem.GET, "GET", todo),
      "PATCH todo": () => call(todoItem.PATCH, "PATCH", todo, { title: "탈취" }),
      "DELETE todo": () => call(todoItem.DELETE, "DELETE", todo),
      "PATCH todo status": () => call(todoStatus.PATCH, "PATCH", todo, { status: "done" }),
      "PATCH todo move": () => call(todoMove.PATCH, "PATCH", todo, { status: "done", orderedIds: [todo] }),
    },
    create: {
      "POST goal": () => goalList.POST(req("POST", "/api/goals", { title: "g", year: 2026 })),
      "POST week": () =>
        weekList.POST(req("POST", "/api/weeks", { title: "w", startDate: "2026-12-21", yearGoalId: goal })),
      "POST todo": () =>
        todoList.POST(req("POST", "/api/todos", { title: "t", date: "2026-12-22", weeklyPlanId: week })),
    },
  };
}

async function seed() {
  const post = async (res: Response) => {
    const r = await read<{ id: string }>(res);
    expect(r.status).toBe(201);
    return r.body.id;
  };
  const goal = await post(await goalList.POST(req("POST", "/", { title: "목표", year: 2026 })));
  const makeWeek = async (startDate: string) =>
    post(await weekList.POST(req("POST", "/", { title: "주", startDate, yearGoalId: goal })));
  const week = await makeWeek("2026-12-21");
  const week2 = await makeWeek("2026-12-28");
  const todo = await post(
    await todoList.POST(req("POST", "/", { title: "비밀", date: "2026-12-22", weeklyPlanId: week })),
  );
  return { goal, week, week2, todo };
}

async function snapshot() {
  const d = await db();
  return Promise.all(["yearGoals", "weeklyPlans", "todos"].map((c) => d.collection(c).find().sort({ _id: 1 }).toArray()));
}

// ---------- 접근 제한 ----------

describe("access control", () => {
  it("returns 401 from every data endpoint without a session, and changes nothing", async () => {
    const ids = await seed();
    const before = await snapshot();
    cookieJar.clear();
    const { list, item, create } = endpoints(ids);
    for (const [name, run] of Object.entries({ ...list, ...item, ...create })) {
      expect((await run()).status, name).toBe(401);
    }
    // 입력이 잘못됐어도 400이 아니라 401
    expect((await todoList.POST(req("POST", "/", "{"))).status).toBe(401);
    expect(await snapshot()).toEqual(before);
  });

  it("rejects an unknown token and an expired session", async () => {
    cookieJar.set(SESSION_COOKIE, "made-up");
    expect((await goalList.GET()).status).toBe(401);

    await signInAs("carol");
    expect((await goalList.GET()).status).toBe(200);
    await (await db()).collection("sessions").updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await goalList.GET()).status).toBe(401);
  });

  it("user B cannot see, change, delete, move or attach to A's items", async () => {
    const ids = await seed();
    const before = await snapshot();
    await signInAs("bob");
    const { list, item, create } = endpoints(ids);

    for (const [name, run] of Object.entries(list)) expect((await read(await run())).body, name).toEqual([]);
    for (const [name, run] of Object.entries(item)) expect((await run()).status, name).toBe(404);
    expect((await create["POST week"]()).status).toBe(422);
    expect((await create["POST todo"]()).status).toBe(422);
    expect(await snapshot()).toEqual(before);
  });

  it("B cannot reach A's items through B's own week or board column", async () => {
    const a = await seed();
    const before = await snapshot();
    await signInAs("bob");
    const b = await seed();
    const status = async (p: Promise<Response>) => (await p).status;

    expect(await status(carryOver.POST(req("POST", "/", { targetWeekId: a.week2 }), ctx(b.week)))).toBe(422);
    expect(await status(weekItem.DELETE(req("DELETE", `/?moveTo=${a.week2}`), ctx(b.week)))).toBe(422);
    expect(await status(weekItem.PATCH(req("PATCH", "/", { yearGoalId: a.goal }), ctx(b.week)))).toBe(422);
    expect(await status(todoItem.PATCH(req("PATCH", "/", { weeklyPlanId: a.week }), ctx(b.todo)))).toBe(422);
    // 순서 목록에 섞은 A의 할 일은 무시된다
    const move = todoMove.PATCH(req("PATCH", "/", { status: "todo", orderedIds: [a.todo, b.todo] }), ctx(b.todo));
    expect(await status(move)).toBe(200);

    const after = await snapshot();
    before.forEach((docs, i) => expect(after[i]).toEqual(expect.arrayContaining(docs)));
  });

  it("checks the session once per request, so a multi-step write is not cut off halfway", async () => {
    const { week } = await seed();
    const get = vi.spyOn(cookieJar, "get");
    const res = await weekItem.PATCH(req("PATCH", "/", { startDate: "2026-12-14" }), ctx(week));
    expect(res.status).toBe(200);
    expect(get).toHaveBeenCalledTimes(1);
    get.mockRestore();
  });

  it("stores the signed-in user's id on new goals, weeks and todos", async () => {
    await seed();
    const user = await (await db()).collection("users").findOne({ username: "tester" });
    for (const docs of await snapshot()) {
      expect(docs.length).toBeGreaterThan(0);
      for (const d of docs) expect(d.user_id).toEqual(user!._id);
    }
  });
});

// ---------- GitHub OAuth ----------

describe("GitHub OAuth", () => {
  const profile = { id: 77, login: "octocat", avatar_url: "https://avatars.githubusercontent.com/u/77" };
  const github = vi.fn<typeof fetch>();

  beforeEach(() => {
    cookieJar.clear();
    vi.stubEnv("GITHUB_CLIENT_ID", "test-id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "test-secret");
    vi.stubEnv("GITHUB_WEB_URL", "");
    vi.stubEnv("GITHUB_API_URL", "");
    vi.stubGlobal("fetch", github);
    vi.spyOn(console, "error").mockImplementation(() => {});
    github.mockReset().mockImplementation(async (url) =>
      Response.json(String(url).endsWith("/user") ? profile : { access_token: "gho_test", token_type: "bearer" }),
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const begin = async () => new URL(location(await login.GET(req("GET", "/auth/github")))!);
  const finish = (query: Record<string, string>) =>
    callback.GET(req("GET", `/auth/github/callback?${new URLSearchParams(query)}`));
  const sessionCount = async () => (await db()).collection("sessions").countDocuments({});
  // setupMemoryDb가 만든 기본 사용자의 세션 1개는 항상 있다
  const BASE_SESSIONS = 1;

  it("redirects to GitHub with state and a PKCE challenge", async () => {
    const res = await login.GET(req("GET", "/auth/github"));
    expect(res.status).toBe(302);
    const url = new URL(location(res)!);
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    const q = Object.fromEntries(url.searchParams);
    expect(q).toMatchObject({
      client_id: "test-id",
      redirect_uri: "http://localhost/auth/github/callback",
      code_challenge_method: "S256",
    });
    expect(q.state).toHaveLength(43);
    expect(q.code_challenge).toHaveLength(43);
    expect(url.href).not.toContain("test-secret");
    expect(url.searchParams.get("state")).not.toBe((await begin()).searchParams.get("state"));
  });

  it("goes back to /login when the environment is not configured", async () => {
    vi.stubEnv("GITHUB_CLIENT_SECRET", "");
    expect(location(await login.GET(req("GET", "/auth/github")))).toBe("/login?error=config");
  });

  it("exchanges the code, stores username and avatar_url, and starts a session", async () => {
    const start = await begin();
    const res = await finish({ code: "abc", state: start.searchParams.get("state")! });
    expect(res.status).toBe(302);
    expect(location(res)).toBe("/board");

    const [tokenUrl, init] = github.mock.calls[0];
    expect(tokenUrl).toBe("https://github.com/login/oauth/access_token");
    const body = Object.fromEntries(init!.body as URLSearchParams);
    expect(body).toMatchObject({ client_id: "test-id", client_secret: "test-secret", code: "abc" });
    expect(sha256(body.code_verifier, "base64url")).toBe(start.searchParams.get("code_challenge"));
    expect(github.mock.calls[1][0]).toBe("https://api.github.com/user");
    expect(new Headers(github.mock.calls[1][1]!.headers).get("authorization")).toBe("Bearer gho_test");

    const user = await (await db()).collection("users").findOne({ github_id: 77 });
    expect(user).toMatchObject({ username: "octocat", avatar_url: profile.avatar_url });

    const token = cookieJar.get(SESSION_COOKIE)!.value;
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(cookieJar.options(SESSION_COOKIE)).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    const session = await (await db()).collection("sessions").findOne({ user_id: user!._id });
    expect(session!._id).toBe(sha256(token, "hex")); // 토큰 자체는 저장하지 않는다
    expect(JSON.stringify([user, session])).not.toMatch(/gho_test/);
    expect((await goalList.GET()).status).toBe(200);
  });

  it("updates the same user on the next sign-in and drops this browser's old session", async () => {
    const signIn = async () => finish({ code: "abc", state: (await begin()).searchParams.get("state")! });
    await signIn();
    profile.login = "renamed";
    try {
      await signIn();
    } finally {
      profile.login = "octocat";
    }
    const users = await (await db()).collection("users").find({ github_id: 77 }).toArray();
    expect(users.map((u) => u.username)).toEqual(["renamed"]);
    expect(await sessionCount()).toBe(BASE_SESSIONS + 1);
  });

  it("rejects a wrong, missing or reused state without calling GitHub", async () => {
    const state = (await begin()).searchParams.get("state")!;
    expect(location(await finish({ code: "abc", state: "x".repeat(43) }))).toBe("/login?error=state");
    expect(location(await finish({ code: "abc", state }))).toBe("/login?error=state"); // 한 번 쓴 쿠키는 지워졌다
    await begin();
    expect(location(await finish({ code: "abc" }))).toBe("/login?error=state");
    expect(github).not.toHaveBeenCalled();
    expect(await sessionCount()).toBe(BASE_SESSIONS);
  });

  it("starts no session when the user cancels or GitHub fails", async () => {
    const state = async () => (await begin()).searchParams.get("state")!;
    expect(location(await finish({ error: "access_denied", state: await state() }))).toBe("/login?error=denied");

    const failures: Array<() => Promise<Response>> = [
      async () => Response.json({ error: "bad_verification_code" }),
      async () => new Response("oops", { status: 500 }),
      async () => Promise.reject(new TypeError("network")),
    ];
    for (const fail of failures) {
      github.mockImplementation(fail);
      expect(location(await finish({ code: "abc", state: await state() }))).toBe("/login?error=github");
    }
    expect(cookieJar.get(SESSION_COOKIE)).toBeUndefined();
    expect(await sessionCount()).toBe(BASE_SESSIONS);
  });
});

describe("logout", () => {
  it("deletes the session from the DB and the cookie, so the old cookie stops working", async () => {
    const token = cookieJar.get(SESSION_COOKIE)!.value;
    const res = await logout.POST();
    expect(res.status).toBe(303);
    expect(location(res)).toBe("/login");
    expect(cookieJar.get(SESSION_COOKIE)).toBeUndefined();
    expect(await (await db()).collection("sessions").countDocuments({})).toBe(0);

    cookieJar.set(SESSION_COOKIE, token);
    expect((await goalList.GET()).status).toBe(401);
  });
});

// ---------- 마이그레이션 ----------

describe("migrateUserId", () => {
  const names = ["yearGoals", "weeklyPlans", "todos"];

  async function legacy() {
    const ids = await seed(); // tester의 데이터
    const d = await db();
    for (const c of names) await d.collection(c).insertOne({ _id: new ObjectId(), title: "예전" });
    return ids;
  }

  it("previews without writing, then assigns only unowned documents, once", async () => {
    await legacy();
    await signInAs("Bob");
    const before = await snapshot();
    const one = { yearGoals: 1, weeklyPlans: 1, todos: 1 };

    expect(await migrateUserId(await db(), "bob", { apply: false })).toEqual(one);
    expect(await snapshot()).toEqual(before);

    expect(await migrateUserId(await db(), "bob", { apply: true })).toEqual(one);
    const bob = await (await db()).collection("users").findOne({ username: "Bob" });
    const after = await snapshot();
    after.forEach((docs, i) =>
      docs.forEach((doc, j) =>
        expect(doc).toEqual(doc.title === "예전" ? { ...before[i][j], user_id: bob!._id } : before[i][j]),
      ),
    );
    expect(await migrateUserId(await db(), "bob", { apply: true })).toEqual({ yearGoals: 0, weeklyPlans: 0, todos: 0 });
  });

  it("writes nothing when the username is unknown", async () => {
    await legacy();
    const before = await snapshot();
    await expect(migrateUserId(await db(), "nobody", { apply: true })).rejects.toThrow("사용자가 없습니다");
    expect(await snapshot()).toEqual(before);
  });
});
