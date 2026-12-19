import SiteIcon, { type SiteIconName } from "./SiteIcon";

type Props = {
  label: string;
  href: string;
  icon?: SiteIconName;
  /** 카드 오른쪽에 보여 줄 클릭 수 */
  clicks: number;
  onClick?: () => void;
};

export default function LinkCard({ label, href, icon, clicks, onClick }: Props) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className="group relative flex min-h-[3.75rem] items-center justify-center rounded-2xl border border-white/80 bg-white/60 px-14 py-4 text-center text-[15px] font-semibold text-stone-700 shadow-[0_1px_2px_rgba(140,80,45,0.06),0_6px_20px_-10px_rgba(140,80,45,0.25)] backdrop-blur-sm transition duration-300 ease-out hover:-translate-y-px hover:bg-white/90 hover:shadow-[0_1px_2px_rgba(140,80,45,0.08),0_12px_28px_-12px_rgba(140,80,45,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300/70 dark:border-white/10 dark:bg-white/[0.05] dark:text-stone-100 dark:shadow-none dark:hover:bg-white/[0.09]"
    >
      {/* 아이콘은 왼쪽에 고정하고 라벨은 카드 정중앙에 둔다 */}
      {icon && (
        <span className="absolute left-5 flex text-stone-700 dark:text-stone-200">
          <SiteIcon name={icon} />
        </span>
      )}
      <span>{label}</span>
      {/* 클릭 수는 오른쪽에 작은 글자로 */}
      <span
        aria-label={`클릭 ${clicks}회`}
        className="absolute right-5 text-xs font-medium tabular-nums text-stone-400 dark:text-stone-500"
      >
        {clicks.toLocaleString("ko-KR")}회
      </span>
    </a>
  );
}
