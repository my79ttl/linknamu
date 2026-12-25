"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Toast } from "@/components/ui/Toast";
import { api, errorMessage } from "@/lib/client/api";
import { defaultCarryTarget, isCarryCandidate } from "@/lib/domain/carryOver";
import type { CarryOverItem, CarryOverResult, WeeklyPlan, YearGoal } from "@/lib/types";

interface Props {
  week: WeeklyPlan;
  /** 전체 주간 계획 (대상 후보) */
  weeks: WeeklyPlan[];
  /** 전체 1년 목표 (후보에 목표 이름 표시) */
  goals: YearGoal[];
  /** 이 주의 todo + doing 수 */
  unfinished: number;
}

/** 실행 취소 토스트를 보여 주는 시간 (계획 B14) */
const UNDO_MS = 10_000;

/** 완료 알림. undo가 있으면 "실행 취소" 버튼을 붙인다 */
interface Notice {
  message: string;
  undo?: { targetWeekId: string; items: CarryOverItem[] };
}

/** 이 주의 미완료 할 일을 다음 주간 계획으로 한 번에 옮긴다 (PRD P1, 계획 B4–B7, B14) */
export function CarryOver({ week, weeks, goals, unfinished }: Props) {
  const router = useRouter();
  const goalTitle = (id: string) => goals.find((g) => g.id === id)?.title ?? "알 수 없는 목표";
  const weekLabel = (w: WeeklyPlan) => `${w.title} (${w.startDate} ~ ${w.endDate})`;

  // "다음" 주간 계획: 이 주가 끝난 뒤 시작하는 주 (B6). 목표가 달라도 된다.
  const candidates = weeks.filter((w) => isCarryCandidate(w, week));
  // 기본값은 같은 목표의 가장 빠른 주. 없으면 비워 두고 사용자가 고른다 (B6).
  const [targetId, setTargetId] = useState(() => defaultCarryTarget(weeks, week)?.id ?? "");
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const closeNotice = useCallback(() => setNotice(null), []);

  // 고른 주가 지워졌거나 후보에서 빠지면 기본값으로
  const target = candidates.find((w) => w.id === targetId) ?? defaultCarryTarget(candidates, week);
  const otherGoal = target !== undefined && target.yearGoalId !== week.yearGoalId;

  async function carry() {
    if (!target) return;
    setConfirming(false);
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      const { moved, items } = await api<CarryOverResult>(`/api/weeks/${week.id}/carry-over`, {
        method: "POST",
        body: { targetWeekId: target.id },
      });
      setNotice({
        message: `${moved}개를 "${target.title}" 주로 옮겼습니다.`,
        undo: moved > 0 ? { targetWeekId: target.id, items } : undefined,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      router.refresh(); // 성공이든 실패든 실제 상태로 다시 그린다
      setPending(false);
    }
  }

  async function undo(input: NonNullable<Notice["undo"]>) {
    setNotice(null);
    setError(null);
    try {
      const { restored } = await api<{ restored: number }>(`/api/weeks/${week.id}/carry-over/undo`, {
        method: "POST",
        body: input,
      });
      setNotice({ message: `${restored}개를 이 주로 되돌렸습니다.` });
    } catch (err) {
      setError(`실행 취소에 실패했습니다: ${errorMessage(err)}`);
    } finally {
      router.refresh();
    }
  }

  const undoInput = notice?.undo;

  return (
    <>
      {unfinished > 0 && (
        <section className="card flex flex-col gap-3" aria-label="미완료 할 일 이월">
          <h2 className="font-semibold">미완료 할 일 이월</h2>
          {candidates.length === 0 ? (
            <p className="text-sm text-zinc-500">
              이 주가 끝난 뒤 시작하는 주간 계획이 없습니다. 다음 주간 계획을 먼저 만드세요.
            </p>
          ) : (
            <label className="label">
              옮길 주간 계획
              <select className="input" value={target?.id ?? ""} onChange={(e) => setTargetId(e.target.value)}>
                {!target && (
                  <option value="" disabled>
                    주를 선택하세요
                  </option>
                )}
                {candidates.map((w) => (
                  <option key={w.id} value={w.id}>
                    {weekLabel(w)} · {goalTitle(w.yearGoalId)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error && (
            <p role="alert" className="error-text">
              {error}
            </p>
          )}
          <button
            type="button"
            className="btn-primary w-fit"
            disabled={!target || pending}
            onClick={() => setConfirming(true)}
          >
            미완료 {unfinished}개 이월
          </button>
          <ConfirmDialog
            open={confirming}
            message={
              target
                ? `미완료 할 일 ${unfinished}개를 "${weekLabel(target)}"로 옮길까요? 옮긴 할 일은 이 주에 '이월'로 남습니다.` +
                  (otherGoal ? ` 할 일 ${unfinished}개가 '${goalTitle(target.yearGoalId)}' 목표로 옮겨집니다.` : "")
                : ""
            }
            confirmLabel="이월"
            tone="primary"
            onConfirm={carry}
            onCancel={() => setConfirming(false)}
          />
        </section>
      )}
      <Toast
        message={notice?.message ?? null}
        onClose={closeNotice}
        tone="success"
        duration={undoInput ? UNDO_MS : undefined}
        action={undoInput && { label: "실행 취소", onClick: () => undo(undoInput) }}
      />
    </>
  );
}
