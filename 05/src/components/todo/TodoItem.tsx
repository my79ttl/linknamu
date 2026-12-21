"use client";

import Link from "next/link";
import { useState } from "react";
import { TodoForm } from "@/components/todo/TodoForm";
import { ItemActions } from "@/components/ui/ItemActions";
import { STATUS_LABEL } from "@/lib/labels";
import type { Status, Todo, WeeklyPlan } from "@/lib/types";

const BADGE: Record<Status, string> = {
  todo: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  doing: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  done: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
};

interface Props {
  todo: Todo;
  weeks: WeeklyPlan[];
  /** 목록 안에서 보여 줄 부가 정보: 날짜(주간 화면) 또는 주간 계획(보드) */
  show: "date" | "week";
}

export function TodoItem({ todo, weeks, show }: Props) {
  const [editing, setEditing] = useState(false);
  const week = weeks.find((w) => w.id === todo.weeklyPlanId);

  if (editing) {
    return (
      <li className="card">
        <TodoForm weeks={weeks} todo={todo} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="card flex items-start justify-between gap-3 py-3" aria-label={todo.title}>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs ${BADGE[todo.status]}`}>{STATUS_LABEL[todo.status]}</span>
          <span className={`break-words ${todo.status === "done" ? "text-zinc-400 line-through" : ""}`}>
            {todo.title}
          </span>
        </div>
        {todo.description && (
          <p className="text-sm whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">{todo.description}</p>
        )}
        <p className="text-xs text-zinc-500">
          {show === "date"
            ? todo.date
            : week && (
                <Link href={`/weeks/${week.id}`} className="hover:underline">
                  {week.title}
                </Link>
              )}
        </p>
      </div>
      <ItemActions
        deletePath={`/api/todos/${todo.id}`}
        confirmMessage={`"${todo.title}" 할 일을 삭제할까요?`}
        onEdit={() => setEditing(true)}
      />
    </li>
  );
}
