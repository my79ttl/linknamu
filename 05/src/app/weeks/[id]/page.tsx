import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { TodoForm } from "@/components/todo/TodoForm";
import { TodoList } from "@/components/todo/TodoList";
import { Loading } from "@/components/ui/Loading";
import { CarryOver } from "@/components/week/CarryOver";
import { WeekItem } from "@/components/week/WeekItem";
import { listGoals } from "@/lib/repo/goals";
import { listTodos } from "@/lib/repo/todos";
import { getWeek, listWeeks } from "@/lib/repo/weeks";
import { orNotFound, requirePageUser } from "@/lib/server/pages";

export default function WeekDetailPage({ params }: PageProps<"/weeks/[id]">) {
  return (
    <>
      <Link href="/weeks" className="text-sm text-zinc-500 hover:underline">
        ← 주간 계획
      </Link>
      <Suspense fallback={<Loading />}>
        <WeekDetail params={params} />
      </Suspense>
    </>
  );
}

async function WeekDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  await requirePageUser();
  const week = await orNotFound(getWeek(id));
  // 할 일을 다른 주로 옮길 수 있도록 전체 주간 목록과 (후보에 이름을 붙일) 목표 목록도 넘긴다
  const [goals, weeks, todos] = await Promise.all([listGoals(), listWeeks(), listTodos({ weekId: week.id })]);

  return (
    <>
      <WeekItem week={week} goals={goals} weeks={weeks} detail />

      <section className="flex flex-col gap-2" aria-label="이 주의 할 일">
        <h2 className="text-lg font-semibold">이 주의 할 일</h2>
        <TodoList
          todos={todos}
          weeks={weeks}
          show="date"
          label="할 일 목록"
          emptyText="이 주에 연결된 할 일이 없습니다."
        />
      </section>

      {/* PRD P1: 미완료 할 일을 다음 주간 계획으로 이월 */}
      <CarryOver week={week} weeks={weeks} goals={goals} unfinished={todos.filter((t) => t.status !== "done").length} />

      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">할 일 추가</h2>
        {/* 주간 기간을 바꾸면 폼의 기본 날짜도 새 기간에 맞게 다시 정한다 */}
        <TodoForm key={week.startDate} weeks={[week]} fixedWeekId={week.id} />
      </section>
    </>
  );
}
