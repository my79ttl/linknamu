"use client";

import { useDroppable } from "@dnd-kit/core";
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
  count: number;
  children: ReactNode;
}

export function BoardColumn({ status, count, children }: Props) {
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
        <span className="ml-auto text-xs font-normal text-zinc-500 tabular-nums">{count}</span>
      </h2>
      <ul className="flex flex-1 flex-col gap-2">{children}</ul>
    </section>
  );
}
