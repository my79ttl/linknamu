export function Loading({ label = "불러오는 중…" }: { label?: string }) {
  return (
    <p role="status" className="animate-pulse text-sm text-zinc-500">
      {label}
    </p>
  );
}
