import Link from "next/link";

export type BoardView = "board" | "list";

/** 보드 보기 / 목록 보기 전환 (PRD 4.1: 일자별 목록 / 보드 뷰) */
export function ViewToggle({ date, view }: { date: string; view: BoardView }) {
  const tab = (v: BoardView, label: string) => (
    <Link
      href={v === "board" ? `/board?date=${date}` : `/board?date=${date}&view=list`}
      aria-current={view === v ? "page" : undefined}
      className={`rounded-md px-3 py-1 text-sm ${
        view === v ? "bg-white shadow-sm dark:bg-zinc-700" : "text-zinc-600 dark:text-zinc-400"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="보기 방식" className="flex w-fit gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
      {tab("board", "보드")}
      {tab("list", "목록")}
    </nav>
  );
}
