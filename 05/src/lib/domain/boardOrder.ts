import { STATUSES, type Status } from "@/lib/types";

// 보드 컬럼 순서 계산 (PRD P1 같은 컬럼 순서 변경, 계획 B8–B9). 순수 함수.

type Item = { id: string; status: Status };

/** 화면에서 먼저 바꾼 컬럼 순서: 상태 → 그 컬럼의 할 일 id 순서 */
export type ColumnOverrides = ReadonlyMap<Status, readonly string[]>;

/**
 * 서버 데이터(정렬된 할 일) 위에 화면에서 먼저 바꾼 컬럼 순서를 덮어 컬럼별 목록을 만든다.
 * - 덮어쓴 컬럼은 그 순서대로, 서버에 없는(지워진) id는 뺀다.
 * - 한 할 일은 한 컬럼에만: 덮어쓴 순서에 있는 할 일이 우선한다.
 * - 덮어쓴 순서에 없는 할 일(다른 탭에서 새로 만든 것 등)은 서버 상태의 컬럼 끝에 붙여 사라지지 않게 한다.
 */
export function arrangeColumns<T extends Item>(todos: readonly T[], overrides: ColumnOverrides): Record<Status, T[]> {
  const byId = new Map(todos.map((t) => [t.id, t]));
  const placed = new Set<string>();
  const columns = Object.fromEntries(STATUSES.map((s) => [s, [] as T[]])) as Record<Status, T[]>;

  for (const [status, ids] of overrides) {
    for (const id of ids) {
      const todo = byId.get(id);
      if (!todo || placed.has(id)) continue;
      columns[status].push(todo.status === status ? todo : { ...todo, status });
      placed.add(id);
    }
  }
  for (const todo of todos) {
    if (!placed.has(todo.id)) columns[todo.status].push(todo);
  }
  return columns;
}

/**
 * 서버 데이터가 덮어쓴 순서를 따라잡은 컬럼의 덮어쓰기를 지운다.
 * 따라잡았다 = 덮어쓴 id 중 서버에 남은 것이 모두 그 상태이고, 서버 컬럼에서 그 id들의 순서가 같다.
 * (서버 컬럼에 다른 할 일이 더 있어도 된다.) 지울 것이 없으면 같은 객체를 돌려준다.
 */
export function settleOverrides(todos: readonly Item[], overrides: ColumnOverrides): ColumnOverrides {
  if (overrides.size === 0) return overrides;
  const byId = new Map(todos.map((t) => [t.id, t]));
  let next: Map<Status, readonly string[]> | null = null;

  for (const [status, ids] of overrides) {
    const alive = ids.filter((id) => byId.has(id));
    if (alive.some((id) => byId.get(id)!.status !== status)) continue;
    const wanted = new Set(alive);
    const server = todos.filter((t) => t.status === status && wanted.has(t.id)).map((t) => t.id);
    if (server.length === alive.length && server.every((id, i) => id === alive[i])) {
      next ??= new Map(overrides);
      next.delete(status);
    }
  }
  return next ?? overrides;
}

export type ColumnIds = Record<Status, readonly string[]>;

export interface DropPlan {
  from: Status;
  to: Status;
  /** 바뀐 컬럼들의 새 순서 (같은 컬럼이면 하나, 다른 컬럼이면 둘) */
  changed: Partial<Record<Status, string[]>>;
}

/**
 * 카드 id를 to 컬럼의 index 자리에 놓을 때의 새 순서. 바뀌는 것이 없으면 null.
 * index: 놓은 뒤 그 카드가 차지할 자리 (범위를 넘으면 끝으로 맞춘다).
 */
export function planDrop(columns: ColumnIds, id: string, to: Status, index: number): DropPlan | null {
  const from = STATUSES.find((s) => columns[s].includes(id));
  if (!from) return null;

  if (from === to) {
    const ids = [...columns[from]];
    const oldIndex = ids.indexOf(id);
    const newIndex = Math.max(0, Math.min(index, ids.length - 1));
    if (newIndex === oldIndex) return null;
    ids.splice(oldIndex, 1);
    ids.splice(newIndex, 0, id);
    return { from, to, changed: { [from]: ids } };
  }

  const source = columns[from].filter((x) => x !== id);
  const target = [...columns[to]];
  target.splice(Math.max(0, Math.min(index, target.length)), 0, id);
  return { from, to, changed: { [from]: source, [to]: target } };
}
