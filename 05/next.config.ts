import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [{ source: "/", destination: "/board", permanent: false }];
  },
  turbopack: {
    // 이 앱은 상위 linknamu 프로젝트(별도 package-lock.json) 안에 있으므로
    // 루트 자동 감지가 상위 폴더를 고르지 않도록 고정한다.
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
