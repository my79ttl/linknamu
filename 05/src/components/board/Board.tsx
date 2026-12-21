"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { BoardColumn } from "@/components/board/BoardColumn";
import { TodoCard, TodoCardBody } from "@/components/board/TodoCard";
import { Toast } from "@/components/ui/Toast";
import { api, errorMessage } from "@/lib/client/api";
import { STATUS_LABEL } from "@/lib/labels";
import { STATUSES, type Status, type Todo, type WeeklyPlan } from "@/lib/types";

interface Props {
  todos: Todo[];
  weeks: WeeklyPlan[];
}

const isStatus = (v: unknown): v is Status => STATUSES.includes(v as Status);

/** 일일 보드: todo / doing / done 컬럼 사이를 끌어서 상태를 바꾼다 (PRD 4.3) */
export function Board({ todos, weeks }: Props) {
  const router = useRouter();
  /**
   * 화면에서 먼저 옮긴 상태 (할 일 id → 새 상태).
   * 서버 데이터(todos) 위에 덮어써서 보여 주므로, 다른 카드의 저장이 끝나 router.refresh()로
   * 아직 반영 전인 데이터가 와도 저장 중인 카드가 제자리로 튀지 않는다.
   */
  const [overrides, setOverrides] = useState<ReadonlyMap<string, Status>>(new Map());
  const [prevTodos, setPrevTodos] = useState(todos);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closeToast = useCallback(() => setError(null), []);

  // 서버 데이터가 새로 오면, 서버가 이미 같은 상태를 가진(또는 사라진) 할 일의 덮어쓰기를 지운다
  if (todos !== prevTodos) {
    setPrevTodos(todos);
    const settled = [...overrides].filter(([id, status]) => {
      const server = todos.find((t) => t.id === id);
      return !server || server.status === status;
    });
    if (settled.length > 0) {
      const next = new Map(overrides);
      for (const [id] of settled) next.delete(id);
      setOverrides(next);
    }
  }

  const items = todos.map((t) => {
    const status = overrides.get(t.id);
    return status ? { ...t, status } : t;
  });

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // 모바일: 짧게 누르고 있어야 드래그가 시작되어 화면 스크롤과 겹치지 않는다
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const weekById = new Map(weeks.map((w) => [w.id, w]));
  const titleOf = (id: string | number) => items.find((t) => t.id === id)?.title ?? "할 일";
  const active = activeId ? items.find((t) => t.id === activeId) : undefined;

  const setSavingFor = (id: string, on: boolean) =>
    setSaving((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const setOverride = (id: string, status: Status | null) =>
    setOverrides((prev) => {
      const next = new Map(prev);
      if (status) next.set(id, status);
      else next.delete(id);
      return next;
    });

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  async function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const id = String(e.active.id);
    const to = e.over?.id;
    const todo = items.find((t) => t.id === id);
    if (!todo || !isStatus(to) || to === todo.status || saving.has(id)) return;

    setOverride(id, to); // 1) 화면 먼저 이동
    setSavingFor(id, true);
    try {
      await api(`/api/todos/${id}/status`, { method: "PATCH", body: { status: to } }); // 2) 즉시 저장
      // 덮어쓰기는 서버 데이터가 같은 상태로 돌아올 때 지워진다 (위 settled 처리)
    } catch (err) {
      setOverride(id, null); // 3) 실패하면 서버가 아는 원래 상태로
      setError(`상태를 저장하지 못해 되돌렸습니다. ${errorMessage(err)}`);
    } finally {
      // 성공이든 실패든 서버 값으로 다시 맞춘다 (진행률, 다른 탭에서 지운 할 일 등)
      router.refresh();
      setSavingFor(id, false);
    }
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `"${titleOf(active.id)}"을(를) 집었습니다.`,
    onDragOver: ({ active, over }) =>
      over && isStatus(over.id) ? `"${titleOf(active.id)}"이(가) ${STATUS_LABEL[over.id]} 컬럼 위에 있습니다.` : undefined,
    onDragEnd: ({ active, over }) =>
      over && isStatus(over.id)
        ? `"${titleOf(active.id)}"을(를) ${STATUS_LABEL[over.id]} 컬럼에 놓았습니다.`
        : `"${titleOf(active.id)}"을(를) 제자리에 놓았습니다.`,
    onDragCancel: ({ active }) => `"${titleOf(active.id)}" 이동을 취소했습니다.`,
  };

  return (
    <>
      <DndContext
        id="todo-board" // 서버/클라이언트 렌더의 접근성 id를 고정해 하이드레이션 불일치를 막는다
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              "스페이스나 엔터로 할 일을 집고, 방향키로 컬럼을 옮긴 뒤 스페이스나 엔터로 놓으세요. Esc로 취소합니다.",
          },
        }}
      >
        {/* 모바일(좁은 화면)에서는 세 컬럼을 위아래로 쌓는다 (AC12) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {STATUSES.map((status) => {
            const column = items.filter((t) => t.status === status);
            return (
              <BoardColumn key={status} status={status} count={column.length}>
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
