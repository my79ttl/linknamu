interface Props {
  progress: number; // 0–100
  /** 라벨 옆에 붙는 설명. 주간 계획은 "done/total" 또는 "완료 1 / 계획 3 (이월 2)", 목표는 "완료 n / 전체 m" */
  detail: string;
  label?: string;
}

/** 진행률 바: 주간 (PRD 4.6), 1년 목표 (PRD P1) */
export function ProgressBar({ progress, detail, label = "진행률" }: Props) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
        <span>
          {label} {detail}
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
