import { connection } from "next/server";
import { Suspense } from "react";
import { TodoFilters, type TodoFilterValue } from "@/components/todo/TodoFilters";
import { TodoList } from "@/components/todo/TodoList";
import { Loading } from "@/components/ui/Loading";
import { listGoals } from "@/lib/repo/goals";
import { listTodos } from "@/lib/repo/todos";
import { listWeeks } from "@/lib/repo/weeks";
import { requirePageUser } from "@/lib/server/pages";
import { STATUSES, type Status } from "@/lib/types";

export const metadata = { title: "모든 할 일 · 할 일 관리" };

export default function TodosPage({ searchParams }: PageProps<"/todos">) {
  return (
    <>
      <h1 className="text-2xl font-semibold">모든 할 일</h1>
      <Suspense fallback={<Loading />}>
        <TodosContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" && v !== "" ? v : undefined);
const isStatus = (v: string | undefined): v is Status => STATUSES.includes(v as Status);

async function TodosContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const rawStatus = one(params.status);
  // 잘못된 상태 값은 무시한다 (계획 2단계). 없는 id는 결과가 비어 보인다.
  const filter: TodoFilterValue = {
    status: isStatus(rawStatus) ? rawStatus : undefined,
    goalId: one(params.goalId),
    weekId: one(params.weekId),
  };

  await connection();
  await requirePageUser();
  const [goals, weeks, todos] = await Promise.all([listGoals(), listWeeks(), listTodos(filter)]);

  return (
    <>
      <TodoFilters goals={goals} weeks={weeks} value={filter} />
      <section className="flex flex-col gap-2" aria-label="필터 결과">
        <p className="text-sm text-zinc-500" role="status">
          {todos.length}개
        </p>
        <TodoList
          todos={todos}
          weeks={weeks}
          show="date"
          label="할 일 목록"
          emptyText="조건에 맞는 할 일이 없습니다."
        />
      </section>
    </>
  );
}
