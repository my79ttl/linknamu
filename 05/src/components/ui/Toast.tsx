"use client";

import { useEffect } from "react";

interface Props {
  message: string | null;
  onClose: () => void;
  /** 자동으로 닫히기까지 (ms) */
  duration?: number;
}

/** 화면 아래에 잠깐 뜨는 오류 알림 (PRD 4.3: 저장 실패 시 오류 표시) */
export function Toast({ message, onClose, duration = 4000 }: Props) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [message, onClose, duration]);

  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div
        role="alert"
        className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-red-600 px-4 py-3 text-sm text-white shadow-lg"
      >
        <span>{message}</span>
        <button type="button" onClick={onClose} aria-label="알림 닫기" className="text-white/80 hover:text-white">
          ✕
        </button>
      </div>
    </div>
  );
}
