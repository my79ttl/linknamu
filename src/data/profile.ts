export type LinkItem = {
  id: string;
  label: string;
  href: string;
};

export type Profile = {
  name: string;
  bio: string;
  /** public/ 아래 이미지 경로 (예: "/profile.jpg"). null이면 이름 첫 글자를 보여 준다. */
  avatar: string | null;
  links: LinkItem[];
};

// TODO: 아래는 모두 보여 주기용 더미 값이다. 실제 내용으로 교체할 것.
export const profile: Profile = {
  name: "청화",
  bio: "클로드 학습중",
  avatar: "/dummy-avatar.svg",
  links: [
    { id: "github", label: "GitHub", href: "https://github.com/" },
    { id: "linkedin", label: "LinkedIn", href: "https://www.linkedin.com/" },
    { id: "blog", label: "Blog", href: "https://example.com/" },
  ],
};
