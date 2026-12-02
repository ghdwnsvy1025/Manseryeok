import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";
import { reissueAuthCookies } from "@/lib/supabase/reissue";

/**
 * 세션 쿠키 갱신만 한다 (@supabase/ssr 권장 방식).
 * 익명 시작(docs/ANON_START.md) 뒤로는 보호 경로가 없다 — 세션이 없는 첫 요청도 리디렉트하지 않고,
 * 페이지가 "준비 중"을 그리는 사이 AnonBoot(클라이언트)가 익명 세션을 만들고 새로 그린다.
 */
/** 인증 서버를 기다리는 최대 시간 */
const AUTH_WAIT_MS = 2500;

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, anonKey } = supabaseEnv();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // 토큰이 만료됐으면 여기서 갱신돼 응답 쿠키에 실린다.
  // 2026-12-02: 기한 없이 기다리면 인증 서버가 느린 동안 로그인한 사람의 모든 화면이 멈춘다(비로그인은 정상).
  // 기한을 넘기면 갱신 없이 통과시킨다 — 페이지가 getClaims로 토큰을 직접 검증하고, 갱신은 다음 요청이 다시 시도한다.
  await Promise.race([supabase.auth.getUser().catch(() => null), new Promise((r) => setTimeout(r, AUTH_WAIT_MS))]);
  // 하루 한 번 세션 쿠키를 서버 쿠키로 다시 — Safari 7일 상한으로 세션이 사라지던 것 (ANON_START.md 8절)
  reissueAuthCookies(request, response);

  return response;
}

export const config = {
  // 정적 파일(ui·cards·characters·icons)은 세션 갱신이 필요 없다 — 이미지 요청마다 엣지에서 getUser가 돌던 것을 막는다
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|ui/|cards-square/|characters/|faces/|og.jpg|manifest.webmanifest|sw.js).*)"],
};
