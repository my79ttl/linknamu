"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { api, errorMessage } from "@/lib/client/api";

interface Props {
  /** 삭제 API 경로 */
  deletePath: string;
  confirmMessage: string;
  onEdit: () => void;
  /** 삭제 후 이동할 경로 (없으면 현재 화면 새로고침) */
  redirectTo?: string;
}

/** 수정 / 삭제 버튼과 삭제 확인, 삭제 실패(409 등) 메시지 */
export function ItemActions({ deletePath, confirmMessage, onEdit, redirectTo }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function remove() {
    setConfirming(false);
    setError(null);
    setPending(true); // 화면이 새로 그려지기 전에 다시 눌러 DELETE가 두 번 가지 않게 한다
    try {
      await api(deletePath, { method: "DELETE" });
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1">
        <button type="button" className="btn-text" onClick={onEdit} disabled={pending}>
          수정
        </button>
        <button type="button" className="btn-text" onClick={() => setConfirming(true)} disabled={pending}>
          삭제
        </button>
      </div>
      {error && (
        <p role="alert" className="error-text text-right text-xs">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirming}
        message={confirmMessage}
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
