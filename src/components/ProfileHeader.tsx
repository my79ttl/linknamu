/* eslint-disable @next/next/no-img-element */
type Props = {
  name: string;
  bio: string;
  avatar: string | null;
};

// 흰 테두리 + 따뜻한 색의 겹 그림자로 사진이 배경에서 살짝 떠 보이게 한다.
const avatarClass =
  "h-28 w-28 rounded-full ring-4 ring-white/90 shadow-[0_18px_40px_-12px_rgba(140,80,45,0.45),0_4px_10px_-2px_rgba(140,80,45,0.18)] sm:h-32 sm:w-32 dark:ring-white/10 dark:shadow-[0_18px_40px_-12px_rgba(0,0,0,0.7),0_4px_10px_-2px_rgba(0,0,0,0.4)]";

export default function ProfileHeader({ name, bio, avatar }: Props) {
  return (
    <header className="flex flex-col items-center text-center">
      {avatar ? (
        <img src={avatar} alt={`${name} 프로필 사진`} className={`${avatarClass} object-cover`} />
      ) : (
        <div
          role="img"
          aria-label={`${name} 프로필 사진`}
          className={`${avatarClass} flex items-center justify-center bg-gradient-to-br from-orange-200 to-rose-200 text-4xl font-semibold text-white dark:from-stone-600 dark:to-stone-700`}
        >
          {name.charAt(0)}
        </div>
      )}
      <h1 className="mt-7 text-2xl font-bold tracking-tight">{name}</h1>
      <p className="mt-2 max-w-xs text-[15px] leading-relaxed text-stone-500 dark:text-stone-400">
        {bio}
      </p>
    </header>
  );
}
