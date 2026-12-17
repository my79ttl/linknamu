import type { SiteIconName } from "@/components/SiteIcon";

export type LinkItem = {
  id: string;
  label: string;
  href: string;
  /** 라벨 앞에 보여 줄 사이트 로고 */
  icon?: SiteIconName;
};

export type Profile = {
  name: string;
  bio: string;
  /** public/ 아래 이미지 경로(예: "/profile.jpg") 또는 외부 이미지 URL. null이면 이름 첫 글자를 보여 준다. */
  avatar: string | null;
  links: LinkItem[];
};

export const profile: Profile = {
  name: "김개발",
  bio: "풀스택 개발자 | 요즘에는 ai 개발에 관심많음.",
  avatar: "/profile.jpg",
  links: [
    { id: "github", label: "GitHub", href: "https://github.com/my79ttl", icon: "github" },
    { id: "excalidraw", label: "앱 디자인 – Excalidraw", href: "https://excalidraw.com/", icon: "excalidraw" },
    { id: "vercel", label: "웹·앱 배포 – Vercel", href: "https://vercel.com/", icon: "vercel" },
  ],
};
