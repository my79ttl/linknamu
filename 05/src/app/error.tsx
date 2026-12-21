"use client"; // 오류 경계는 클라이언트 컴포넌트여야 한다

import { useEffect } from "react";

/** DB 연결 실패 등 예상하지 못한 오류가 났을 때의 화면 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="card flex flex-col items-start gap-3" role="alert">
      <h1 className="text-lg font-semibold">문제가 생겼습니다</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요. 계속되면 DB 연결 설정(MONGODB_URI)을 확인하세요.
      </p>
      <button type="button" className="btn-primary" onClick={() => retry()}>
        다시 시도
      </button>
    </section>
  );
}
