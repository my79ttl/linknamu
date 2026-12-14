"use client";

import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

// 현재 테마는 <html>의 "dark" 클래스가 기준이다.
// (layout.tsx의 스크립트가 첫 화면이 그려지기 전에 이 클래스를 정해 둔다.)
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getSnapshot(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

// 서버 렌더링 때는 테마를 알 수 없다.
function getServerSnapshot(): Theme | null {
  return null;
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore<Theme | null>(subscribe, getSnapshot, getServerSnapshot);
  const isDark = theme === "dark";

  function toggle() {
    const next: Theme = isDark ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("theme", next);
    } catch {}
  }

  const label = isDark ? "밝은 화면으로 전환" : "어두운 화면으로 전환";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-lg transition hover:scale-105 dark:border-stone-600 dark:bg-stone-800"
    >
      {/* 테마를 읽기 전에는 아이콘 자리만 잡아 둔다 */}
      <span aria-hidden="true">{theme === null ? "" : isDark ? "☀️" : "🌙"}</span>
    </button>
  );
}
