"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

const TABS = [
  { href: "/", label: "오늘", match: (p: string) => p === "/" },
  { href: "/write", label: "쓰기", match: (p: string) => p.startsWith("/write") },
  { href: "/me", label: "나", match: (p: string) => p.startsWith("/me") },
];

/** 탭을 눌렀는데 아직 화면이 안 바뀐 동안(서버 응답 대기) 라벨 옆에 보이는 점. loading.tsx 뼈대를 없앤 대신(2026-10-08:
    뼈대가 "빈 박스"로 보인다는 피드백) 이전 화면이 그대로 남고 이 점만 깜빡인다. 모양은 globals.css .nav-pending */
function Pending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className="nav-pending" data-on={pending ? "" : undefined} />;
}

/** 오늘 · 쓰기 · 나. 로그인·프로필 입력 화면에서는 숨긴다. */
export function BottomNav() {
  const path = usePathname();
  const router = useRouter();

  // 탭을 옮길 때마다 나머지 두 탭을 미리 받아 둔다 (2026-10-08 진단). 이 nav는 layout에 한 번 마운트돼 머물러서
  // <Link prefetch>는 첫 마운트에 한 번만 받고, 처음 열린 화면(예: /)은 미리 받은 적이 없어 돌아올 때 뼈대가 떴다.
  // router.prefetch는 캐시에 신선한 것이 있으면 다시 받지 않는다 (staleTimes.dynamic 30초).
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void };
    const run = () => {
      for (const t of TABS) if (!t.match(path)) router.prefetch(t.href);
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run);
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(run, 300);
    return () => window.clearTimeout(id);
  }, [path, router]);

  if (path.startsWith("/login") || path.startsWith("/onboarding") || path.startsWith("/welcome") || path.startsWith("/restore") || path.startsWith("/privacy") || path.startsWith("/terms") || path.startsWith("/auth")) return null;

  return (
    <nav
      aria-label="주 메뉴"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/90 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {TABS.map((t) => {
          const active = t.match(path);
          return (
            <li key={t.href}>
              {/* prefetch={true}: 동적 라우트의 전체 RSC를 미리 받아 둔다(기본은 loading 경계까지만). staleTimes.dynamic과 짝 */}
              <Link
                href={t.href}
                prefetch={true}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-[3px] text-[15px] ${
                  active ? "font-bold text-gold-ink" : "text-muted"
                }`}
              >
                {/* v3.20 Q3 = A: 탭 아이콘(오늘 = 해, 쓰기 = 붓, 나 = 도장). 고른 탭 아이콘은 금빛 장식, 라벨은 gold-ink + 금빛 밑줄(v3.26) — 모양은 디자이너(.nav-icon, .nav-label) */}
                <span aria-hidden className="nav-icon" data-icon={t.href === "/" ? "sun" : t.href === "/write" ? "brush" : "seal"} />
                <span className="nav-label relative">
                  {t.label}
                  <Pending />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
