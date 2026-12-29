"use client";

import Link from "next/link";
import { useState } from "react";
import { ItemActions } from "@/components/ui/ItemActions";
import { ProgressBar } from "@/components/week/ProgressBar";
import { WeekForm } from "@/components/week/WeekForm";
import { defaultCarryTarget } from "@/lib/domain/carryOver";
import type { WeeklyPlan, WeeklyPlanWithProgress, YearGoal } from "@/lib/types";

interface Props {
  week: WeeklyPlanWithProgress;
  /** 전체 1년 목표 */
  goals: YearGoal[];
  /** 전체 주간 계획 (삭제할 때 할 일을 옮길 후보) */
  weeks: WeeklyPlan[];
  /** 상세 화면에서는 제목을 링크로 만들지 않고, 삭제 후 목록으로 이동 */
  detail?: boolean;
}

export function WeekItem({ week, goals, weeks, detail = false }: Props) {
  const [editing, setEditing] = useState(false);
  const [moveTo, setMoveTo] = useState("");
  const goal = goals.find((g) => g.id === week.yearGoalId);

  // 할 일이 있는 주는 다른 주로 옮긴 뒤에만 지울 수 있다 (PRD 4.5).
  // 기본값은 이월과 같은 규칙: 같은 목표의 다음 주. 없으면 사용자가 고른다.
  const hasTodos = week.totalCount > 0;
  const candidates = weeks.filter((w) => w.id !== week.id);
  const target = candidates.find((w) => w.id === moveTo) ?? defaultCarryTarget(candidates, week);
  const goalTitle = (id: string) => goals.find((g) => g.id === id)?.title ?? "알 수 없는 목표";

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
          deletePath={`/api/weeks/${week.id}${hasTodos && target ? `?moveTo=${target.id}` : ""}`}
          confirmMessage={
            `"${week.title}" 주간 계획을 삭제할까요?` +
            (hasTodos ? ` 연결된 할 일 ${week.totalCount}개는 다른 주로 옮겨집니다.` : "")
          }
          confirmDisabled={hasTodos && !target}
          confirmContent={
            hasTodos &&
            (candidates.length === 0 ? (
              <p className="text-sm text-zinc-500">할 일을 옮길 다른 주간 계획이 없습니다. 주간 계획을 먼저 만드세요.</p>
            ) : (
              <div className="flex flex-col gap-2">
                <label className="label">
                  할 일을 옮길 주간 계획
                  <select className="input" value={target?.id ?? ""} onChange={(e) => setMoveTo(e.target.value)}>
                    {!target && (
                      <option value="" disabled>
                        주를 선택하세요
                      </option>
                    )}
                    {candidates.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title} ({w.startDate} ~ {w.endDate}) · {goalTitle(w.yearGoalId)}
                      </option>
                    ))}
                  </select>
                </label>
                {target && target.yearGoalId !== week.yearGoalId && (
                  <p className="text-sm text-zinc-500">
                    할 일이 &apos;{goalTitle(target.yearGoalId)}&apos; 목표로 옮겨집니다.
                  </p>
                )}
              </div>
            ))
          }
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
