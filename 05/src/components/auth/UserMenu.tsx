import Image from "next/image";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";

/** 로그인한 사용자의 아바타, 이름, 로그아웃 버튼. 로그인하지 않았으면 아무것도 보이지 않는다 */
export async function UserMenu() {
  await connection(); // 세션 만료 확인에 현재 시각을 쓰므로 요청 때 렌더링한다
  // 루트 레이아웃의 오류는 error.tsx가 받지 못한다. DB 장애 때는 메뉴만 숨기고 오류 화면은 페이지에 맡긴다.
  const user = await getCurrentUser().catch((err) => {
    console.error(err);
    return null;
  });
  if (!user) return null;
  return (
    <>
      <Image src={user.avatar_url} alt="" width={24} height={24} unoptimized className="rounded-full" />
      <span className="truncate">{user.username}</span>
      {/* 전체 이동으로 처리해 브라우저에 남은 화면 캐시도 함께 비운다 */}
      <form action="/auth/logout" method="post">
        <button type="submit" className="btn-text">
          로그아웃
        </button>
      </form>
    </>
  );
}
