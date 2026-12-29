import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/errors";

/** 저장소 함수가 404를 던지면 Next의 not-found 화면으로 보낸다. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) notFound();
    throw err;
  }
}

/** 로그인하지 않았거나 세션이 만료됐으면 로그인 화면으로 보낸다. 데이터를 읽기 전에 부른다. */
export async function requirePageUser(): Promise<void> {
  if (!(await getCurrentUser())) redirect("/login");
}
