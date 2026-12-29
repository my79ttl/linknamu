import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { GoalItem } from "@/components/goal/GoalItem";
import { Loading } from "@/components/ui/Loading";
import { WeekForm } from "@/components/week/WeekForm";
import { WeekItem } from "@/components/week/WeekItem";
import { getGoal, listGoals } from "@/lib/repo/goals";
import { listWeeks } from "@/lib/repo/weeks";
import { orNotFound, requirePageUser } from "@/lib/server/pages";

export default function GoalDetailPage({ params }: PageProps<"/goals/[id]">) {
  return (
    <>
      <Link href="/goals" className="text-sm text-zinc-500 hover:underline">
        ← 1년 목표
      </Link>
      <Suspense fallback={<Loading />}>
        <GoalDetail params={params} />
      </Suspense>
    </>
  );
}

async function GoalDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  await requirePageUser();
  const goal = await orNotFound(getGoal(id));
  // 주간 계획을 수정·삭제할 때 다른 목표나 주를 고를 수 있도록 전체 목록도 넘긴다
  const [goals, allWeeks] = await Promise.all([listGoals(), listWeeks()]);
  const weeks = allWeeks.filter((w) => w.yearGoalId === goal.id);

  return (
    <>
      <GoalItem goal={goal} detail />

      {/* PRD 3절 7번: 1년 목표 화면에서 연결된 주간 계획 확인 */}
      <section className="flex flex-col gap-3" aria-label="연결된 주간 계획">
        <h2 className="text-lg font-semibold">연결된 주간 계획</h2>
        {weeks.length === 0 ? (
          <p className="empty">이 목표에 연결된 주간 계획이 없습니다.</p>
        ) : (
          weeks.map((w) => <WeekItem key={w.id} week={w} goals={goals} weeks={allWeeks} />)
        )}
      </section>

      <section className="card">
        <WeekForm goals={[goal]} fixedGoalId={goal.id} />
      </section>
    </>
  );
}
