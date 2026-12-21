"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/client/api";
import type { YearGoal } from "@/lib/types";

interface Props {
  /** 있으면 수정, 없으면 생성 */
  goal?: YearGoal;
  onDone?: () => void;
}

const noSubscribe = () => () => {};

/**
 * 브라우저 기준 올해. 서버 렌더에서는 null.
 * 서버(Vercel은 UTC)에서 정하면 1월 1일 한국 시간 오전 9시 전에는 작년이 되므로 브라우저에서 정한다.
 */
function useBrowserYear(): number | null {
  return useSyncExternalStore(
    noSubscribe,
    () => new Date().getFullYear(),
    () => null,
  );
}

export function GoalForm({ goal, onDone }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(goal?.title ?? "");
  // 사용자가 입력하기 전(null)에는 기본 연도를 보여 준다.
  const [typedYear, setYear] = useState<string | null>(goal ? String(goal.year) : null);
  const thisYear = useBrowserYear();
  const year = typedYear ?? (thisYear === null ? "" : String(thisYear));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const body = { title, year: Number(year) };
      if (goal) await api(`/api/goals/${goal.id}`, { method: "PATCH", body });
      else await api("/api/goals", { method: "POST", body });
      if (!goal) setTitle("");
      router.refresh();
      onDone?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label={goal ? "1년 목표 수정" : "1년 목표 추가"}>
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <label className="label">
          목표
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
        </label>
        <label className="label">
          연도
          <input
            className="input"
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(e) => setYear(e.target.value)}
            required
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={pending}>
          {goal ? "저장" : "목표 추가"}
        </button>
        {onDone && goal && (
          <button type="button" className="btn-secondary" onClick={onDone}>
            취소
          </button>
        )}
      </div>
    </form>
  );
}
