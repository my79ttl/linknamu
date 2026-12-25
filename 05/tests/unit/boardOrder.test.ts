import { describe, expect, it } from "vitest";
import { arrangeColumns, planDrop, settleOverrides, type ColumnOverrides } from "@/lib/domain/boardOrder";
import type { Status } from "@/lib/types";

const t = (id: string, status: Status = "todo") => ({ id, status });
const ids = (cols: Record<Status, { id: string }[]>) => ({
  todo: cols.todo.map((x) => x.id),
  doing: cols.doing.map((x) => x.id),
  done: cols.done.map((x) => x.id),
});
const ov = (entries: [Status, string[]][]): ColumnOverrides => new Map(entries);

describe("arrangeColumns", () => {
  it("follows server order without overrides", () => {
    expect(ids(arrangeColumns([t("a"), t("b", "done"), t("c")], new Map()))).toEqual({
      todo: ["a", "c"],
      doing: [],
      done: ["b"],
    });
  });

  it("applies column overrides and their status", () => {
    const cols = arrangeColumns([t("a"), t("b"), t("c")], ov([["todo", ["c", "a"]], ["done", ["b"]]]));
    expect(ids(cols)).toEqual({ todo: ["c", "a"], doing: [], done: ["b"] });
    expect(cols.done[0].status).toBe("done");
  });

  it("drops deleted ids, keeps unknown new todos, never shows a todo twice", () => {
    const cols = arrangeColumns([t("a"), t("n"), t("b", "doing")], ov([["todo", ["gone", "a"]], ["done", ["b"]]]));
    expect(ids(cols)).toEqual({ todo: ["a", "n"], doing: [], done: ["b"] });
  });
});

describe("settleOverrides", () => {
  it("clears a column once the server has the same order", () => {
    const o = ov([["todo", ["c", "a"]], ["done", ["b"]]]);
    const next = settleOverrides([t("c"), t("a"), t("b")], o);
    expect([...next.keys()]).toEqual(["done"]); // b는 서버에서 아직 todo
    expect(settleOverrides([t("c"), t("a"), t("b", "done")], o).size).toBe(0);
  });

  it("keeps an override while the server is behind (another card's refresh)", () => {
    // slow 카드(s)를 done으로 옮기는 중, fast 카드(f) 저장 뒤 새로고침: 서버에는 s가 아직 todo
    const server = [t("s"), t("x")];
    const next = settleOverrides(server, ov([["todo", ["x"]], ["done", ["s"]]]));
    expect([...next.keys()]).toEqual(["done"]);
    // s는 여전히 done 컬럼에 보이고 todo 컬럼에 겹쳐 나오지 않는다
    expect(ids(arrangeColumns(server, next))).toEqual({ todo: ["x"], doing: [], done: ["s"] });
  });

  it("tolerates extra server todos and deleted ids", () => {
    expect(settleOverrides([t("a"), t("new"), t("b")], ov([["todo", ["a", "gone", "b"]]])).size).toBe(0);
  });

  it("returns the same object when nothing settles", () => {
    const o = ov([["todo", ["b", "a"]]]);
    expect(settleOverrides([t("a"), t("b")], o)).toBe(o);
  });
});

describe("planDrop", () => {
  const cols = { todo: ["a", "b", "c"], doing: [], done: ["x", "y"] };

  it("reorders within a column", () => {
    expect(planDrop(cols, "c", "todo", 0)).toEqual({ from: "todo", to: "todo", changed: { todo: ["c", "a", "b"] } });
    expect(planDrop(cols, "a", "todo", 9)).toEqual({ from: "todo", to: "todo", changed: { todo: ["b", "c", "a"] } });
  });

  it("is null when nothing changes", () => {
    expect(planDrop(cols, "b", "todo", 1)).toBeNull();
    expect(planDrop(cols, "missing", "todo", 0)).toBeNull();
  });

  it("moves across columns into a position", () => {
    expect(planDrop(cols, "a", "done", 1)).toEqual({
      from: "todo",
      to: "done",
      changed: { todo: ["b", "c"], done: ["x", "a", "y"] },
    });
    expect(planDrop(cols, "a", "doing", 5)?.changed.doing).toEqual(["a"]);
  });
});
