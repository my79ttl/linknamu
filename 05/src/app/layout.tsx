import type { Metadata } from "next";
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
        <NavBar />
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
