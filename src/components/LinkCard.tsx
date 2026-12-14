type Props = {
  label: string;
  href: string;
};

export default function LinkCard({ label, href }: Props) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-2xl border-[1.5px] border-stone-800 bg-white px-5 py-4 text-center font-semibold transition hover:-translate-y-0.5 hover:shadow-[0_4px_0_theme(colors.stone.800)] focus-visible:-translate-y-0.5 focus-visible:shadow-[0_4px_0_theme(colors.stone.800)] focus-visible:outline-none dark:border-stone-300 dark:bg-stone-800 dark:hover:shadow-[0_4px_0_theme(colors.stone.300)] dark:focus-visible:shadow-[0_4px_0_theme(colors.stone.300)]"
    >
      {label}
    </a>
  );
}
