import { connection } from "next/server";
import { Suspense } from "react";
import { Loading } from "@/components/ui/Loading";
import { WeekForm } from "@/components/week/WeekForm";
import { WeekItem } from "@/components/week/WeekItem";
import { listGoals } from "@/lib/repo/goals";
import { listWeeks } from "@/lib/repo/weeks";
import { requirePageUser } from "@/lib/server/pages";

export const metadata = { title: "주간 계획 · 할 일 관리" };

export default function WeeksPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">주간 계획</h1>
      <Suspense fallback={<Loading />}>
        <WeeksContent />
      </Suspense>
    </>
  );
}

async function WeeksContent() {
  await connection();
  await requirePageUser();
  const [goals, weeks] = await Promise.all([listGoals(), listWeeks()]);

  return (
    <>
      <section className="card">
        <WeekForm goals={goals} />
      </section>
      <section className="flex flex-col gap-3" aria-label="주간 계획 목록">
        {weeks.length === 0 ? (
          goals.length > 0 && <p className="empty">아직 주간 계획이 없습니다.</p>
        ) : (
          weeks.map((w) => <WeekItem key={w.id} week={w} goals={goals} weeks={weeks} />)
        )}
      </section>
    </>
  );
}
