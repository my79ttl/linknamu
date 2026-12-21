"use client";

import Link from "next/link";
import { useState } from "react";
import { GoalForm } from "@/components/goal/GoalForm";
import { ItemActions } from "@/components/ui/ItemActions";
import type { YearGoal } from "@/lib/types";

interface Props {
  goal: YearGoal;
  weekCount: number;
  /** 상세 화면에서는 제목을 링크로 만들지 않고, 삭제 후 목록으로 이동 */
  detail?: boolean;
}

export function GoalItem({ goal, weekCount, detail = false }: Props) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <div className="card">
        <GoalForm goal={goal} onDone={() => setEditing(false)} />
      </div>
    );
  }

  const title = detail ? (
    <h1 className="text-xl font-semibold">{goal.title}</h1>
  ) : (
    <Link href={`/goals/${goal.id}`} className="font-medium hover:underline">
      {goal.title}
    </Link>
  );

  return (
    <article className="card flex items-start justify-between gap-3" aria-label={goal.title}>
      <div className="flex flex-col gap-1">
        {title}
        <p className="text-sm text-zinc-500">
          {goal.year}년 · 주간 계획 {weekCount}개
        </p>
      </div>
      <ItemActions
        deletePath={`/api/goals/${goal.id}`}
        confirmMessage={`"${goal.title}" 목표를 삭제할까요?`}
        onEdit={() => setEditing(true)}
        redirectTo={detail ? "/goals" : undefined}
      />
    </article>
  );
}
