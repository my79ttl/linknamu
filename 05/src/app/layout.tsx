import type { Metadata } from "next";
import { Suspense } from "react";
import { UserMenu } from "@/components/auth/UserMenu";
import { NavBar } from "@/components/ui/NavBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "할 일 관리",
  description: "할 일 → 주간 계획 → 1년 목표",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        {/* 좁은 화면에서는 보드가 아래로 밀리지 않도록 맨 아래에, 넓은 화면에서는 메뉴 위에 둔다 */}
        <div
          role="group"
          aria-label="내 계정"
          className="order-last mx-auto flex h-9 w-full max-w-3xl items-center justify-end gap-2 px-4 text-sm sm:order-none"
        >
          <Suspense>
            <UserMenu />
          </Suspense>
        </div>
        <NavBar />
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
