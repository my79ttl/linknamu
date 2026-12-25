"use client";

import Link from "next/link";
import { useState } from "react";
import { GoalForm } from "@/components/goal/GoalForm";
import { ItemActions } from "@/components/ui/ItemActions";
import { ProgressBar } from "@/components/week/ProgressBar";
import type { YearGoalWithProgress } from "@/lib/types";

interface Props {
  goal: YearGoalWithProgress;
  /** 상세 화면에서는 제목을 링크로 만들지 않고, 삭제 후 목록으로 이동 */
  detail?: boolean;
}

export function GoalItem({ goal, detail = false }: Props) {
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
    <article className="card flex flex-col gap-3" aria-label={goal.title}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          {title}
          <p className="text-sm text-zinc-500">
            {goal.year}년 · 주간 계획 {goal.weekCount}개
          </p>
        </div>
        <ItemActions
          deletePath={`/api/goals/${goal.id}`}
          confirmMessage={`"${goal.title}" 목표를 삭제할까요?`}
          onEdit={() => setEditing(true)}
          redirectTo={detail ? "/goals" : undefined}
        />
      </div>
      {/* PRD P1: 연결된 모든 주의 완료 수 합 ÷ 할 일 수 합 (계획 B1–B2) */}
      <ProgressBar
        progress={goal.progress}
        label="목표 진행률"
        detail={`완료 ${goal.doneCount} / 전체 ${goal.totalCount}`}
      />
    </article>
  );
}
