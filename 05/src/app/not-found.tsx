import Link from "next/link";

export default function NotFound() {
  return (
    <section className="card flex flex-col items-start gap-3">
      <h1 className="text-lg font-semibold">찾을 수 없는 페이지입니다</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">삭제되었거나 주소가 잘못되었을 수 있습니다.</p>
      <Link href="/board" className="btn-primary">
        보드로 가기
      </Link>
    </section>
  );
}
