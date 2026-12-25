"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { ReactNode } from "react";
import { STATUS_LABEL } from "@/lib/labels";
import type { Status } from "@/lib/types";

const ACCENT: Record<Status, string> = {
  todo: "bg-zinc-400",
  doing: "bg-amber-500",
  done: "bg-emerald-500",
};

interface Props {
  status: Status;
  /** 이 컬럼 카드들의 id (보이는 순서) */
  ids: string[];
  children: ReactNode;
}

export function BoardColumn({ status, ids, children }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      ref={setNodeRef}
      aria-label={`${STATUS_LABEL[status]} 컬럼`}
      data-status={status}
      className={`flex min-h-32 flex-col gap-2 rounded-xl border-2 p-3 transition-colors ${
        isOver
          ? "border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-800"
          : "border-transparent bg-zinc-100/70 dark:bg-zinc-900/60"
      }`}
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <span className={`h-2 w-2 rounded-full ${ACCENT[status]}`} aria-hidden />
        {STATUS_LABEL[status]}
        <span className="ml-auto text-xs font-normal text-zinc-500 tabular-nums">{ids.length}</span>
      </h2>
      {/* 같은 컬럼 안에서 끌어 순서를 바꾼다 (PRD P1) */}
      <SortableContext id={`column-${status}`} items={ids} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-1 flex-col gap-2">{children}</ul>
      </SortableContext>
    </section>
  );
}
