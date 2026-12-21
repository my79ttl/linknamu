interface Props {
  progress: number; // 0–100
  done: number;
  total: number;
  label?: string;
}

/** 주간 진행률 바 (PRD 4.6) */
export function ProgressBar({ progress, done, total, label = "진행률" }: Props) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
        <span>
          {label} {done}/{total}
        </span>
        <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{progress}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
      >
        <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
