"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { BoardColumn } from "@/components/board/BoardColumn";
import { TodoCard, TodoCardBody } from "@/components/board/TodoCard";
import { Toast } from "@/components/ui/Toast";
import { api, errorMessage } from "@/lib/client/api";
import { arrangeColumns, planDrop, settleOverrides, type ColumnOverrides } from "@/lib/domain/boardOrder";
import { STATUS_LABEL } from "@/lib/labels";
import { STATUSES, type Status, type Todo, type WeeklyPlan } from "@/lib/types";

interface Props {
  todos: Todo[];
  weeks: WeeklyPlan[];
}

const isStatus = (v: unknown): v is Status => STATUSES.includes(v as Status);

/**
 * 놓을 곳 고르기 (포인터 좌표가 없는 키보드 이동은 끌고 있는 카드와 겹치는 영역으로):
 * 1) 포인터 아래의 카드
 * 2) 컬럼 위지만 카드가 아닌 곳(카드 사이 틈, 제목, 여백)이면 그 컬럼에서 가장 가까운 카드
 *    — 컬럼 자체를 고르면 "맨 끝"이 되어 끌던 미리보기와 다른 자리에 저장된다
 * 3) 빈 컬럼이면 컬럼
 */
const collisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const found = hits.length > 0 ? hits : rectIntersection(args);
  const cards = found.filter((c) => !isStatus(c.id));
  if (cards.length > 0) return cards;

  const column = found.find((c) => isStatus(c.id));
  if (!column) return found;
  const inColumn = args.droppableContainers.filter(
    (c) => c.data.current?.sortable?.containerId === `column-${String(column.id)}`,
  );
  if (inColumn.length === 0) return [column];
  return closestCenter({ ...args, droppableContainers: inColumn });
};

/** 드래그를 시작한 포인터 위치 (키보드면 null) */
function startPointerY(event: Event): number | null {
  if ("clientY" in event && typeof event.clientY === "number") return event.clientY;
  if (typeof TouchEvent !== "undefined" && event instanceof TouchEvent) {
    const touch = event.touches[0] ?? event.changedTouches[0];
    return touch ? touch.clientY : null;
  }
  return null;
}

/**
 * 일일 보드: todo / doing / done 컬럼 사이를 끌어서 상태를 바꾸고 (PRD 4.3),
 * 같은 컬럼 안에서 끌어서 순서를 바꾼다 (PRD P1).
 */
export function Board({ todos, weeks }: Props) {
  const router = useRouter();
  /**
   * 화면에서 먼저 바꾼 컬럼 순서 (상태 → id 순서).
   * 서버 데이터(todos) 위에 덮어써서 보여 주므로, 다른 카드의 저장이 끝나 router.refresh()로
   * 아직 반영 전인 데이터가 와도 저장 중인 카드가 제자리로 튀지 않는다.
   */
  const [overrides, setOverrides] = useState<ColumnOverrides>(new Map());
  const [prevTodos, setPrevTodos] = useState(todos);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closeToast = useCallback(() => setError(null), []);
  /**
   * 저장 요청은 놓은 순서대로 하나씩 보낸다. 같은 컬럼의 순서를 통째로 다시 매기는 요청이
   * 겹쳐 도착 순서가 뒤바뀌면, 서버 순서와 화면 순서가 영영 어긋날 수 있다.
   */
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** 저장이 실패하면 1 증가: 실패한 화면 상태 위에서 만든, 아직 안 보낸 요청은 버린다 */
  const generation = useRef(0);

  // 서버 데이터가 새로 오면, 서버가 이미 같은 순서를 가진 컬럼의 덮어쓰기를 지운다
  if (todos !== prevTodos) {
    setPrevTodos(todos);
    const settled = settleOverrides(todos, overrides);
    if (settled !== overrides) setOverrides(settled);
  }

  const columns = arrangeColumns(todos, overrides);
  const items = STATUSES.flatMap((s) => columns[s]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // 모바일: 짧게 누르고 있어야 드래그가 시작되어 화면 스크롤과 겹치지 않는다
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const weekById = new Map(weeks.map((w) => [w.id, w]));
  const titleOf = (id: UniqueIdentifier) => items.find((t) => t.id === id)?.title ?? "할 일";
  const active = activeId ? items.find((t) => t.id === activeId) : undefined;

  /** 놓을 곳의 컬럼과 그 컬럼 안 자리 (1부터) */
  function placeOf(overId: UniqueIdentifier): { status: Status; position: number } | null {
    if (isStatus(overId)) return { status: overId, position: columns[overId].length + 1 };
    const over = items.find((t) => t.id === overId);
    if (!over) return null;
    return { status: over.status, position: columns[over.status].findIndex((t) => t.id === overId) + 1 };
  }

  const setSavingFor = (id: string, on: boolean) =>
    setSaving((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  async function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const { active: dragged, over } = e;
    const id = String(dragged.id);
    const todo = items.find((t) => t.id === id);
    if (!todo || !over || saving.has(id)) return;

    // 놓은 자리: 빈 컬럼이면 끝, 카드 위면 그 카드 자리 (다른 컬럼이면 포인터가 카드 아래쪽 절반일 때 그 다음)
    let to: Status;
    let index: number;
    if (isStatus(over.id)) {
      to = over.id;
      index = columns[to].length;
    } else {
      const target = items.find((t) => t.id === over.id);
      if (!target) return;
      to = target.status;
      index = columns[to].findIndex((t) => t.id === target.id);
      if (to !== todo.status) {
        // 포인터 위치 = 옮겨진 카드 위치 + 처음 잡은 지점의 카드 안 간격. dnd-kit이 자동 스크롤까지 반영해
        // over.rect와 같은 기준으로 계산해 주는 translated를 쓴다 (키보드면 카드 가운데).
        const rect = dragged.rect.current.translated;
        const initial = dragged.rect.current.initial;
        const startY = startPointerY(e.activatorEvent);
        const grab = startY !== null && initial ? startY - initial.top : rect ? rect.height / 2 : 0;
        if (rect && rect.top + grab > over.rect.top + over.rect.height / 2) index++;
      }
    }

    const ids = Object.fromEntries(STATUSES.map((s) => [s, columns[s].map((t) => t.id)])) as Record<Status, string[]>;
    const plan = planDrop(ids, id, to, index);
    if (!plan) return; // 같은 자리에 놓으면 요청 없음

    setOverrides((prev) => {
      const next = new Map(prev);
      for (const [s, order] of Object.entries(plan.changed)) next.set(s as Status, order);
      return next;
    }); // 1) 화면 먼저 이동
    setSavingFor(id, true);

    const gen = generation.current;
    const save = async () => {
      try {
        if (gen !== generation.current) return; // 앞선 저장이 실패해 이미 서버 상태로 되돌림
        // 2) 저장: 상태와 대상 컬럼의 순서를 함께
        await api(`/api/todos/${id}/move`, { method: "PATCH", body: { status: to, orderedIds: plan.changed[to] } });
        // 덮어쓰기는 서버 데이터가 같은 순서로 돌아올 때 지워진다 (위 settleOverrides)
      } catch (err) {
        // 3) 실패하면 서버가 아는 상태로 전부 되돌리고, 그 위에서 만든 대기 중 요청도 버린다
        generation.current++;
        setOverrides(new Map());
        const what = plan.from === plan.to ? "순서를" : "상태를";
        setError(`${what} 저장하지 못해 되돌렸습니다. ${errorMessage(err)}`);
      } finally {
        // 성공이든 실패든 서버 값으로 다시 맞춘다 (진행률, 다른 탭에서 지운 할 일 등)
        router.refresh();
        setSavingFor(id, false);
      }
    };
    queue.current = queue.current.then(save);
    await queue.current;
  }

  const where = (overId: UniqueIdentifier) => {
    const place = placeOf(overId);
    return place && `${STATUS_LABEL[place.status]} 컬럼 ${place.position}번째`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `"${titleOf(active.id)}"을(를) 집었습니다.`,
    onDragOver: ({ active, over }) => {
      const place = over && where(over.id);
      return place ? `"${titleOf(active.id)}"이(가) ${place} 자리 위에 있습니다.` : undefined;
    },
    onDragEnd: ({ active, over }) => {
      const place = over && where(over.id);
      return place
        ? `"${titleOf(active.id)}"을(를) ${place} 자리에 놓았습니다.`
        : `"${titleOf(active.id)}"을(를) 제자리에 놓았습니다.`;
    },
    onDragCancel: ({ active }) => `"${titleOf(active.id)}" 이동을 취소했습니다.`,
  };

  return (
    <>
      <DndContext
        id="todo-board" // 서버/클라이언트 렌더의 접근성 id를 고정해 하이드레이션 불일치를 막는다
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              "스페이스나 엔터로 할 일을 집고, 방향키로 컬럼이나 순서를 옮긴 뒤 스페이스나 엔터로 놓으세요. Esc로 취소합니다.",
          },
        }}
      >
        {/* 모바일(좁은 화면)에서는 세 컬럼을 위아래로 쌓는다 (AC12) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {STATUSES.map((status) => {
            const column = columns[status];
            return (
              <BoardColumn key={status} status={status} ids={column.map((t) => t.id)}>
                {column.map((t) => (
                  <TodoCard key={t.id} todo={t} week={weekById.get(t.weeklyPlanId)} saving={saving.has(t.id)} />
                ))}
              </BoardColumn>
            );
          })}
        </div>
        <DragOverlay>
          {active && (
            <div className="rotate-2 cursor-grabbing rounded-lg border border-zinc-300 bg-white p-3 shadow-xl dark:border-zinc-600 dark:bg-zinc-900">
              <TodoCardBody todo={active} week={weekById.get(active.weeklyPlanId)} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
      <Toast message={error} onClose={closeToast} />
    </>
  );
}
