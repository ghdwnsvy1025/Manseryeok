import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const diary = path.resolve(__dirname, "../diary");
const shim = (f: string) => path.resolve(__dirname, "src/shims", f);

// 사주 일기(apps/diary)의 화면 조각과 계산을 그대로 가져다 쓴다. Next에 묶인 것만 얇은 대역으로 바꾼다.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: path.join(diary, "public"),
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: [
      { find: /^@\/app\/actions$/, replacement: shim("actions.ts") },
      { find: /^@\/lib\/analytics$/, replacement: shim("analytics.ts") },
      { find: /^next\/link$/, replacement: shim("next-link.tsx") },
      { find: /^next\/navigation$/, replacement: shim("next-navigation.ts") },
      { find: /^server-only$/, replacement: shim("empty.ts") },
      // 온보딩 폼(ProfileForm)이 옆 파일로 끌어오는 Google 연결 버튼 — 앱인토스는 토스 로그인만 허용한다. 빈 대역으로 바꿔 Supabase 로그인 코드가 묶이지 않게 한다
      { find: /^\.\/GoogleStart$/, replacement: shim("google-start.tsx") },
      // 나 탭 만세력 낱장(SajuChartPanel) 안의 유료 풀이 권유와 sajucow.com 주소 — 앱인토스는 밖으로 나가는 링크 · 자사 서비스 유도를 허용하지 않는다
      { find: /^@\/components\/PaidInvite$/, replacement: shim("paid-invite.tsx") },
      { find: /^@\/lib\/sajucow$/, replacement: shim("sajucow.ts") },
      { find: /^react$/, replacement: path.resolve(__dirname, "node_modules/react") },
      { find: /^react-dom$/, replacement: path.resolve(__dirname, "node_modules/react-dom") },
      { find: /^@\//, replacement: `${diary}/src/` },
    ],
  },
  // 저장소 맨 위에 레거시(Tailwind 3)용 postcss 설정이 있다 — Vite가 위로 올라가 그것을 집지 않게 여기서 끊는다
  css: { postcss: { plugins: [] } },
  server: { port: 5183, fs: { allow: [path.resolve(__dirname, "../..")] } },
  build: { outDir: "dist", emptyOutDir: true },
});
