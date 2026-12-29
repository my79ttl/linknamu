"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { addDays, isValidDateString } from "@/lib/domain/dates";
import { api, errorMessage } from "@/lib/client/api";
import type { WeeklyPlanWithProgress, YearGoal } from "@/lib/types";

interface Props {
  goals: YearGoal[];
  /** 있으면 수정, 없으면 생성 */
  week?: WeeklyPlanWithProgress;
  /** 목표 상세 화면처럼 목표가 정해진 경우 */
  fixedGoalId?: string;
  onDone?: () => void;
}

export function WeekForm({ goals, week, fixedGoalId, onDone }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(week?.title ?? "");
  const [startDate, setStartDate] = useState(week?.startDate ?? "");
  const [yearGoalId, setYearGoalId] = useState(week?.yearGoalId ?? fixedGoalId ?? goals[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const selectedGoal = goals.find((g) => g.id === yearGoalId);
  const endDate = isValidDateString(startDate) ? addDays(startDate, 6) : null;

  if (goals.length === 0) {
    return <p className="empty">주간 계획을 만들려면 먼저 1년 목표를 추가하세요.</p>;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const body = { title, startDate, yearGoalId };
      if (week) await api(`/api/weeks/${week.id}`, { method: "PATCH", body });
      else await api("/api/weeks", { method: "POST", body });
      if (!week) {
        setTitle("");
        setStartDate("");
      }
      router.refresh();
      onDone?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label={week ? "주간 계획 수정" : "주간 계획 추가"}>
      <label className="label">
        주간 계획
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="label">
          시작일
          <input
            className="input"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            // 시작일은 목표 연도 안 (전제 A6)
            min={selectedGoal ? `${selectedGoal.year}-01-01` : undefined}
            max={selectedGoal ? `${selectedGoal.year}-12-31` : undefined}
            required
          />
        </label>
        {!fixedGoalId && (
          <label className="label">
            1년 목표
            <select className="input" value={yearGoalId} onChange={(e) => setYearGoalId(e.target.value)} required>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.year} · {g.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="text-xs text-zinc-500" aria-live="polite">
        {endDate ? `기간: ${startDate} ~ ${endDate} (7일)` : "시작일을 고르면 종료일이 자동으로 정해집니다."}
      </p>
      {week && week.totalCount > 0 && endDate && startDate !== week.startDate && (
        <p className="text-xs text-zinc-500">연결된 할 일 {week.totalCount}개의 날짜도 같은 간격만큼 옮겨집니다.</p>
      )}
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={pending}>
          {week ? "저장" : "주간 계획 추가"}
        </button>
        {onDone && week && (
          <button type="button" className="btn-secondary" onClick={onDone}>
            취소
          </button>
        )}
      </div>
    </form>
  );
}
