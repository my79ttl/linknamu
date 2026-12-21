"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/client/api";
import { isValidDateString, isWithin } from "@/lib/domain/dates";
import { STATUS_LABEL } from "@/lib/labels";
import { STATUSES, type Status, type Todo, type WeeklyPlan } from "@/lib/types";

interface Props {
  weeks: WeeklyPlan[];
  /** 있으면 수정, 없으면 생성 */
  todo?: Todo;
  /** 생성할 때 기본 날짜 (보드에서 보고 있는 날짜) */
  defaultDate?: string;
  /** 주간 계획 상세처럼 주가 정해진 경우 */
  fixedWeekId?: string;
  onDone?: () => void;
}

function weekContaining(weeks: WeeklyPlan[], date: string | undefined): WeeklyPlan | undefined {
  if (!date || !isValidDateString(date)) return undefined;
  return weeks.find((w) => isWithin(date, w.startDate, w.endDate));
}

export function TodoForm({ weeks, todo, defaultDate, fixedWeekId, onDone }: Props) {
  const router = useRouter();
  const initialWeek =
    weeks.find((w) => w.id === (todo?.weeklyPlanId ?? fixedWeekId)) ?? weekContaining(weeks, defaultDate) ?? weeks[0];

  const [title, setTitle] = useState(todo?.title ?? "");
  const [description, setDescription] = useState(todo?.description ?? "");
  const [weeklyPlanId, setWeeklyPlanId] = useState(initialWeek?.id ?? "");
  const [date, setDate] = useState(
    todo?.date ??
      (initialWeek && defaultDate && isWithin(defaultDate, initialWeek.startDate, initialWeek.endDate)
        ? defaultDate
        : (initialWeek?.startDate ?? "")),
  );
  const [status, setStatus] = useState<Status>(todo?.status ?? "todo");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (weeks.length === 0) {
    return <p className="empty">할 일을 만들려면 먼저 주간 계획을 추가하세요.</p>;
  }

  const week = weeks.find((w) => w.id === weeklyPlanId);

  function changeWeek(id: string) {
    setWeeklyPlanId(id);
    const next = weeks.find((w) => w.id === id);
    // 날짜가 새 주의 기간 밖이면 그 주의 첫날로 맞춘다 (PRD 4.5)
    if (next && !(isValidDateString(date) && isWithin(date, next.startDate, next.endDate))) {
      setDate(next.startDate);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const base = { title, description, date, weeklyPlanId };
      if (todo) {
        await api(`/api/todos/${todo.id}`, { method: "PATCH", body: { ...base, status } });
      } else {
        await api("/api/todos", { method: "POST", body: description ? base : { title, date, weeklyPlanId } });
        setTitle("");
        setDescription("");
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
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label={todo ? "할 일 수정" : "할 일 추가"}>
      <label className="label">
        할 일
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
      </label>
      <label className="label">
        설명 (선택)
        <textarea
          className="input min-h-16"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        {!fixedWeekId && (
          <label className="label">
            주간 계획
            <select className="input" value={weeklyPlanId} onChange={(e) => changeWeek(e.target.value)} required>
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title} ({w.startDate} ~ {w.endDate})
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="label">
          날짜
          <input
            className="input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            // 할 일 날짜는 주간 계획 기간 안 (PRD 4.5)
            min={week?.startDate}
            max={week?.endDate}
            required
          />
        </label>
        {todo && (
          <label className="label">
            상태
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={pending}>
          {todo ? "저장" : "할 일 추가"}
        </button>
        {onDone && todo && (
          <button type="button" className="btn-secondary" onClick={onDone}>
            취소
          </button>
        )}
      </div>
    </form>
  );
}
