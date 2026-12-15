"use client";
// 오른쪽 위 단추 하나 (명세 57 · 58 → 66: 웹판에도 토스판과 같은 자리 · 같은 크기로).
// 오늘 · 쓰기 · 나에서는 톱니(설정), 설정 · 방침 · 약관에서는 같은 자리의 닫기(X). 모양은 globals.css .corner-btn(아이콘 28px 선 그림, 손가락 자리 48px).
// 토스판은 셸(apps/toss/src/App.tsx)이 같은 클래스로 한 번 그린다. 웹은 셸(layout.tsx)이 아니라 화면의 <main> 안에 둔다 —
// 그래서 <main>이 기준(relative)이고, 자리는 .corner-btn--page가 본문 여백만큼 당겨 토스판과 같은 곳(화면 위 18px · 오른쪽 10px)에 선다.
import Link from "next/link";
import { useRouter } from "next/navigation";

/** 톱니를 누른 화면 — 설정의 X가 그 화면으로 돌려보낸다 (토스판 App.tsx의 lastTab과 같은 일) */
const FROM_KEY = "saju-corner-from";

/** 톱니: 설정으로 간다. 오늘 · 쓰기 · 나의 <main className="relative"> 안에 둔다 */
export function SettingsGear() {
  return (
    <Link
      href="/settings"
      prefetch={true}
      aria-label="설정"
      className="corner-btn corner-btn--page"
      onClick={() => {
        try {
          sessionStorage.setItem(FROM_KEY, `${window.location.pathname}${window.location.search}`);
        } catch {
          /* 저장소가 없으면 X가 오늘로 보낼 뿐 */
        }
      }}
    >
      <span aria-hidden className="nav-icon" data-icon="gear" />
    </Link>
  );
}

/** 앞 칸이 이 앱의 화면인가 — 이 주소로 바로 들어온 문서(바깥 링크 · 주소 입력 · 새로 고침)면 같은 사이트에서 왔을 때만 */
function canGoBack(): boolean {
  if (window.history.length <= 1) return false;
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const landedHere = nav ? new URL(nav.name).pathname === window.location.pathname : false;
    if (!landedHere) return true;
    return document.referrer !== "" && new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * 닫기(X). to="tab"(설정): 톱니를 누른 화면으로, 기억이 없으면 오늘로.
 * to="back"(방침 · 약관 — 보던 화면 위에 잠깐 펼친 글): 한 칸 뒤로, 돌아갈 곳이 없으면 오늘로.
 */
export function CornerClose({ to }: { to: "tab" | "back" }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="닫기"
      className="corner-btn corner-btn--page"
      onClick={() => {
        if (to === "back") {
          if (canGoBack()) router.back();
          else router.push("/");
          return;
        }
        let from: string | null = null;
        try {
          from = sessionStorage.getItem(FROM_KEY);
        } catch {
          /* 아래에서 오늘로 */
        }
        router.push(from && from.startsWith("/") && !from.startsWith("//") && !from.startsWith("/settings") ? from : "/");
      }}
    >
      <span aria-hidden className="nav-icon" data-icon="close" />
    </button>
  );
}
