/* eslint-disable @next/next/no-img-element */
type Props = {
  name: string;
  bio: string;
  avatar: string | null;
};

export default function ProfileHeader({ name, bio, avatar }: Props) {
  return (
    <header className="flex flex-col items-center text-center">
      {avatar ? (
        <img
          src={avatar}
          alt={`${name} 프로필 사진`}
          className="h-44 w-44 rounded-full object-cover shadow-md sm:h-48 sm:w-48"
        />
      ) : (
        <div
          role="img"
          aria-label={`${name} 프로필 사진`}
          className="flex h-44 w-44 items-center justify-center rounded-full bg-stone-300 text-5xl font-bold text-white shadow-md sm:h-48 sm:w-48 dark:bg-stone-600"
        >
          {name.charAt(0)}
        </div>
      )}
      <h1 className="mt-5 text-[22px] font-bold">{name}</h1>
      <p className="mt-1.5 text-[15px] text-stone-500 dark:text-stone-400">{bio}</p>
    </header>
  );
}
