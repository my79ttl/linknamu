import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Board } from "@/components/board/Board";
import { DateNav } from "@/components/board/DateNav";
import { GoToToday } from "@/components/board/GoToToday";
import { ViewToggle } from "@/components/board/ViewToggle";
import { TodoForm } from "@/components/todo/TodoForm";
import { TodoList } from "@/components/todo/TodoList";
import { Loading } from "@/components/ui/Loading";
import { isValidDateString, isWithin } from "@/lib/domain/dates";
import { listTodos } from "@/lib/repo/todos";
import { listWeeks } from "@/lib/repo/weeks";
import { requirePageUser } from "@/lib/server/pages";

export const metadata = { title: "보드 · 할 일 관리" };

export default function BoardPage({ searchParams }: PageProps<"/board">) {
  return (
    <Suspense fallback={<Loading />}>
      <BoardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BoardContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { date, view: viewParam } = await searchParams;
  if (typeof date !== "string" || !isValidDateString(date)) return <GoToToday />;
  const view = viewParam === "list" ? "list" : "board";

  await connection();
  await requirePageUser();
  const [todos, weeks] = await Promise.all([listTodos({ date }), listWeeks()]);
  const hasWeek = weeks.some((w) => isWithin(date, w.startDate, w.endDate));

  return (
    <>
      <DateNav date={date} />
      <ViewToggle date={date} view={view} />

      {view === "board" ? (
        <>
          {todos.length === 0 && <p className="empty">이 날의 할 일이 없습니다. 아래에서 추가하세요.</p>}
          {/* 날짜가 바뀌면 보드 상태(낙관적 이동, 저장 중 표시)를 새로 시작한다 */}
          <Board key={date} todos={todos} weeks={weeks} />
        </>
      ) : (
        <section className="flex flex-col gap-2" aria-label="이 날의 할 일">
          <TodoList todos={todos} weeks={weeks} show="week" label="할 일 목록" emptyText="이 날의 할 일이 없습니다." />
        </section>
      )}

      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">할 일 추가</h2>
        {weeks.length > 0 && !hasWeek && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            이 날짜를 포함하는 주간 계획이 없습니다.{" "}
            <Link href="/weeks" className="underline">
              주간 계획 추가하기
            </Link>
          </p>
        )}
        {/* 날짜를 옮기면 폼의 기본 날짜도 새로 정해지도록 다시 만든다 */}
        <TodoForm key={date} weeks={weeks} defaultDate={date} />
      </section>
    </>
  );
}
