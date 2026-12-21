import { notFound } from "next/navigation";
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
