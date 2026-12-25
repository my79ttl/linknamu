"use client";

import { useEffect } from "react";

interface Props {
  message: string | null;
  onClose: () => void;
  /** 자동으로 닫히기까지 (ms) */
  duration?: number;
  /** error: 저장 실패 등 (기본), success: 작업 완료 안내 */
  tone?: "error" | "success";
  /** 알림 안의 동작 버튼 (예: 이월 "실행 취소", 계획 B14) */
  action?: { label: string; onClick: () => void };
}

/** 화면 아래에 잠깐 뜨는 알림 (PRD 4.3: 저장 실패 시 오류 표시, P1: 이월 완료 안내와 실행 취소) */
export function Toast({ message, onClose, duration = 4000, tone = "error", action }: Props) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [message, onClose, duration]);

  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div
        role={tone === "error" ? "alert" : "status"}
        className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${
          tone === "error" ? "bg-red-600" : "bg-emerald-600"
        }`}
      >
        <span>{message}</span>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="shrink-0 rounded-md bg-white/20 px-2 py-1 font-semibold hover:bg-white/30"
          >
            {action.label}
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="알림 닫기" className="text-white/80 hover:text-white">
          ✕
        </button>
      </div>
    </div>
  );
}
