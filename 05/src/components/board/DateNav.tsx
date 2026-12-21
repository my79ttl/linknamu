"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, formatDateKo, localToday } from "@/lib/domain/dates";

/** 보드 날짜 이동: 이전 / 다음 / 오늘 / 날짜 고르기 */
export function DateNav({ date }: { date: string }) {
  const router = useRouter();
  const go = (d: string) => `/board?date=${d}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="mr-auto text-2xl font-semibold">{formatDateKo(date)}</h1>
      <Link href={go(addDays(date, -1))} className="btn-secondary px-3" aria-label="이전 날">
        ←
      </Link>
      <button type="button" className="btn-secondary px-3" onClick={() => router.push(go(localToday()))}>
        오늘
      </button>
      <Link href={go(addDays(date, 1))} className="btn-secondary px-3" aria-label="다음 날">
        →
      </Link>
      <input
        type="date"
        aria-label="날짜 고르기"
        className="input w-auto"
        value={date}
        onChange={(e) => e.target.value && router.push(go(e.target.value))}
      />
    </div>
  );
}
