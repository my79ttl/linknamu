"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  open: boolean;
  message: string;
  confirmLabel?: string;
  /** 메시지 아래에 붙는 추가 입력 */
  children?: ReactNode;
  confirmDisabled?: boolean;
  /** danger: 삭제처럼 되돌릴 수 없는 동작 (기본), primary: 그 밖의 확인 */
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}

/** 삭제 같은 되돌릴 수 없는 동작 전 확인 창 (PRD 4.1). 네이티브 <dialog>를 쓴다. */
export function ConfirmDialog({
  open,
  message,
  confirmLabel = "삭제",
  tone = "danger",
  children,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault(); // Esc도 취소로 처리
        onCancel();
      }}
      className="m-auto w-[min(90vw,24rem)] rounded-xl bg-white p-5 text-zinc-900 shadow-xl backdrop:bg-black/40 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <p className="mb-5">{message}</p>
      {children && <div className="mb-5">{children}</div>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn-secondary">
          취소
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={confirmDisabled}
          className={tone === "danger" ? "btn-danger" : "btn-primary"}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
