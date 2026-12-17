import LinkList from "@/components/LinkList";
import ProfileHeader from "@/components/ProfileHeader";
import ThemeToggle from "@/components/ThemeToggle";
import { profile } from "@/data/profile";

// wireframe.png 구성: 원형 프로필 사진 → 이름 → 한 줄 소개 → 링크 카드 목록(세로)
// 표시되는 내용은 src/data/profile.ts 의 더미 값이다.
export default function Home() {
  return (
    <main className="relative mx-auto flex min-h-screen w-full max-w-md flex-col items-center px-7 pb-20 pt-24 sm:px-8 sm:pt-28">
      {/* 다크모드 토글 */}
      <div className="absolute right-5 top-5 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      {/* 상단: 원형 프로필 사진, 이름, 한 줄 소개 */}
      <ProfileHeader name={profile.name} bio={profile.bio} avatar={profile.avatar} />

      {/* 하단: 링크 카드 목록 */}
      <nav aria-label="링크 목록" className="mt-12 w-full">
        <LinkList links={profile.links} />
      </nav>
    </main>
  );
}
