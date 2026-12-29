import { Suspense } from "react";
import { LOGIN_ERRORS, type LoginError } from "@/lib/auth/constants";

export const metadata = { title: "로그인 · 할 일 관리" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <section className="card mx-auto mt-10 flex w-full max-w-sm flex-col gap-4 text-center">
      <h1 className="text-xl font-semibold">로그인</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">할 일을 보려면 GitHub 계정으로 로그인하세요.</p>
      <Suspense>
        <ErrorText searchParams={searchParams} />
      </Suspense>
      {/* 라우트 핸들러로 가는 전체 이동이어야 하므로 Link를 쓰지 않는다 */}
      <a href="/auth/github" className="btn-primary">
        GitHub로 로그인
      </a>
    </section>
  );
}

const isLoginError = (v: unknown): v is LoginError => typeof v === "string" && Object.hasOwn(LOGIN_ERRORS, v);

async function ErrorText({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { error } = await searchParams;
  if (!isLoginError(error)) return null;
  return (
    <p className="error-text" role="alert">
      {LOGIN_ERRORS[error]}
    </p>
  );
}
