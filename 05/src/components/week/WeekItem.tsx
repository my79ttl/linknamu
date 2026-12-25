"use client";

import Link from "next/link";
import { useState } from "react";
import { ItemActions } from "@/components/ui/ItemActions";
import { ProgressBar } from "@/components/week/ProgressBar";
import { WeekForm } from "@/components/week/WeekForm";
import type { WeeklyPlanWithProgress, YearGoal } from "@/lib/types";

interface Props {
  week: WeeklyPlanWithProgress;
  goals: YearGoal[];
  /** 상세 화면에서는 제목을 링크로 만들지 않고, 삭제 후 목록으로 이동 */
  detail?: boolean;
}

export function WeekItem({ week, goals, detail = false }: Props) {
  const [editing, setEditing] = useState(false);
  const goal = goals.find((g) => g.id === week.yearGoalId);

  if (editing) {
    return (
      <div className="card">
        <WeekForm goals={goals} week={week} onDone={() => setEditing(false)} />
      </div>
    );
  }

  const title = detail ? (
    <h1 className="text-xl font-semibold">{week.title}</h1>
  ) : (
    <Link href={`/weeks/${week.id}`} className="font-medium hover:underline">
      {week.title}
    </Link>
  );

  return (
    <article className="card flex flex-col gap-3" aria-label={week.title}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          {title}
          <p className="text-sm text-zinc-500">
            {week.startDate} ~ {week.endDate}
            {goal && (
              <>
                {" · "}
                <Link href={`/goals/${goal.id}`} className="hover:underline">
                  {goal.title}
                </Link>
              </>
            )}
          </p>
        </div>
        <ItemActions
          deletePath={`/api/weeks/${week.id}`}
          confirmMessage={`"${week.title}" 주간 계획을 삭제할까요?`}
          onEdit={() => setEditing(true)}
          redirectTo={detail ? "/weeks" : undefined}
        />
      </div>
      {/* 이월해 나간 할 일도 이 주의 계획으로 센다 (계획 B4) */}
      <ProgressBar
        progress={week.progress}
        detail={
          week.carriedCount > 0
            ? `완료 ${week.doneCount} / 계획 ${week.totalCount + week.carriedCount} (이월 ${week.carriedCount})`
            : `${week.doneCount}/${week.totalCount}`
        }
      />
    </article>
  );
}
