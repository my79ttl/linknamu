"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading } from "@/components/ui/Loading";
import { localToday } from "@/lib/domain/dates";

/**
 * /board 에 날짜가 없으면 사용자의 현지 "오늘"로 보낸다.
 * 서버(Vercel은 UTC)에서 오늘을 정하면 한국 시간 오전 9시 전에는 어제가 되므로 브라우저에서 정한다.
 */
export function GoToToday() {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/board?date=${localToday()}`);
  }, [router]);
  return <Loading label="오늘 날짜로 이동 중…" />;
}
