import { connection } from "next/server";
import { Suspense } from "react";
import { GoalForm } from "@/components/goal/GoalForm";
import { GoalItem } from "@/components/goal/GoalItem";
import { Loading } from "@/components/ui/Loading";
import { listGoals } from "@/lib/repo/goals";
import { requirePageUser } from "@/lib/server/pages";

export const metadata = { title: "1년 목표 · 할 일 관리" };

export default function GoalsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">1년 목표</h1>
      <Suspense fallback={<Loading />}>
        <GoalsContent />
      </Suspense>
    </>
  );
}

async function GoalsContent() {
  await connection(); // DB를 매 요청마다 읽는다
  await requirePageUser();
  const goals = await listGoals();

  return (
    <>
      <section className="card">
        <GoalForm />
      </section>
      <section className="flex flex-col gap-3" aria-label="1년 목표 목록">
        {goals.length === 0 ? (
          <p className="empty">아직 1년 목표가 없습니다. 위에서 첫 목표를 추가하세요.</p>
        ) : (
          goals.map((g) => <GoalItem key={g.id} goal={g} />)
        )}
      </section>
    </>
  );
}
