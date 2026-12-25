"use client";

import { useSortable } from "@dnd-kit/sortable";
import type { Todo, WeeklyPlan } from "@/lib/types";

interface CardBodyProps {
  todo: Todo;
  week?: WeeklyPlan;
}

/** 카드 내용 (보드 안의 카드와 드래그 중 떠 있는 카드가 함께 쓴다) */
export function TodoCardBody({ todo, week }: CardBodyProps) {
  return (
    <>
      <p className={`break-words text-sm font-medium ${todo.status === "done" ? "text-zinc-400 line-through" : ""}`}>
        {todo.title}
      </p>
      {todo.description && <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{todo.description}</p>}
      {week && <p className="mt-2 truncate text-xs text-zinc-400">{week.title}</p>}
    </>
  );
}

interface Props extends CardBodyProps {
  /** 저장 중이면 다시 끌 수 없다 (연속 드래그로 응답 순서가 뒤바뀌는 것 방지) */
  saving: boolean;
}

export function TodoCard({ todo, week, saving }: Props) {
  const { attributes, listeners, setNodeRef, isDragging, transform, transition } = useSortable({
    id: todo.id,
    disabled: saving,
  });
  // 같은 컬럼 안에서 끄는 동안 다른 카드가 비켜 서는 움직임
  const style = {
    transform: transform ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
  };

  // dnd-kit이 끄는 요소에 role="button"을 붙이므로, <li>의 목록 항목 역할을 지키려고 안쪽 <div>를 끌게 한다.
  return (
    <li>
      <div
        ref={setNodeRef}
        style={style}
        {...listeners}
        {...attributes}
        aria-label={todo.title}
        aria-roledescription="끌 수 있는 할 일"
        aria-busy={saving}
        className={`cursor-grab touch-none rounded-lg border border-zinc-200 bg-white p-3 shadow-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-zinc-900 active:cursor-grabbing dark:border-zinc-700 dark:bg-zinc-900 dark:focus-visible:ring-zinc-100 ${
          isDragging ? "opacity-30" : ""
        } ${saving ? "animate-pulse" : ""}`}
      >
        <TodoCardBody todo={todo} week={week} />
      </div>
    </li>
  );
}
