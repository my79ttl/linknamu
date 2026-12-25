"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUS_LABEL } from "@/lib/labels";
import { STATUSES, type Status, type WeeklyPlan, type YearGoal } from "@/lib/types";

export interface TodoFilterValue {
  status?: Status;
  weekId?: string;
  goalId?: string;
}

interface Props {
  goals: YearGoal[];
  weeks: WeeklyPlan[];
  value: TodoFilterValue;
}

/** 필터 조건은 URL 쿼리로 유지해 새로고침·공유해도 같은 결과를 보인다 (계획 B11) */
export function toTodosHref(value: TodoFilterValue): string {
  const params = new URLSearchParams();
  if (value.status) params.set("status", value.status);
  if (value.goalId) params.set("goalId", value.goalId);
  if (value.weekId) params.set("weekId", value.weekId);
  const qs = params.toString();
  return qs ? `/todos?${qs}` : "/todos";
}

/** 모든 할 일 필터: 상태 / 1년 목표 / 주간 계획 (PRD P1, 각각 단일 선택 · AND) */
export function TodoFilters({ goals, weeks, value }: Props) {
  const router = useRouter();
  const weekOptions = value.goalId ? weeks.filter((w) => w.yearGoalId === value.goalId) : weeks;

  const update = (patch: TodoFilterValue) => router.replace(toTodosHref({ ...value, ...patch }), { scroll: false });

  function changeGoal(goalId: string) {
    // 목표를 바꾸면 그 목표에 속하지 않는 주간 선택은 푼다
    const keepWeek = value.weekId && weeks.some((w) => w.id === value.weekId && w.yearGoalId === goalId);
    update({ goalId: goalId || undefined, weekId: !goalId || keepWeek ? value.weekId : undefined });
  }

  const active = Boolean(value.status || value.goalId || value.weekId);

  return (
    <form aria-label="할 일 필터" className="card flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="label">
          상태
          <select
            className="input"
            value={value.status ?? ""}
            onChange={(e) => update({ status: (e.target.value || undefined) as Status | undefined })}
          >
            <option value="">전체</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          1년 목표
          <select className="input" value={value.goalId ?? ""} onChange={(e) => changeGoal(e.target.value)}>
            <option value="">전체</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.year} · {g.title}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          주간 계획
          <select
            className="input"
            value={value.weekId ?? ""}
            onChange={(e) => update({ weekId: e.target.value || undefined })}
          >
            <option value="">전체</option>
            {weekOptions.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title} ({w.startDate} ~ {w.endDate})
              </option>
            ))}
          </select>
        </label>
      </div>
      {active && (
        <Link href="/todos" className="w-fit text-sm text-zinc-500 underline">
          필터 초기화
        </Link>
      )}
    </form>
  );
}
