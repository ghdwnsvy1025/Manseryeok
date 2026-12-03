import { createContext, useContext, useSyncExternalStore } from "react";

/**
 * 작은 해시 라우터 (새 의존성 없음). 주소는 `#/`, `#/write?date=…`, `#/onboarding`, `#/intro`(첫 소개 — 세 장은 한 주소 안에서 넘긴다) 꼴.
 *
 * 토스 내비게이션 바의 뒤로 가기는 브라우저 히스토리를 한 칸 되돌리고, 더 되돌릴 칸이 없으면 미니앱을 닫는다.
 * 그래서 "쌓는 이동"과 "쌓지 않는 이동"을 나눈다 — 히스토리 깊이는 history.state.d에 적어 둔다.
 *   깊이 0 = 미니앱이 열린 자리(뒤로 = 종료). 오늘 화면이 여기 있다.
 *   깊이 1 = 오늘에서 들어간 화면(쓰기·나·생년월일 고치기). 그 안에서 옆 화면으로 가면 갈아 끼운다(쌓지 않는다) → 뒤로 = 오늘.
 *   깊이 2 = 그 위에 잠깐 펼친 글(개인정보처리방침·이용약관). 뒤로 = 보던 화면.
 * 오늘("/")로 가는 이동은 쌓인 만큼 되돌린다(새 칸을 쌓지 않는다) → 오늘에서 뒤로 = 늘 종료.
 */
export interface Route {
  /** "/write" */
  path: string;
  /** "?date=2026-12-02" 또는 "" */
  search: string;
  /** path + search */
  href: string;
}
export type NavMode = "auto" | "push" | "replace";

/** 잠깐 펼쳐 읽고 돌아오는 글 — 보던 화면 위에 쌓는다 */
const DOCS = new Set(["/privacy", "/terms"]);
export const isDoc = (path: string): boolean => DOCS.has(path);

function parse(raw: string): Route {
  let href = raw.replace(/^#/, "") || "/";
  if (!href.startsWith("/")) href = `/${href}`;
  const q = href.indexOf("?");
  let path = q < 0 ? href : href.slice(0, q);
  const search = q < 0 ? "" : href.slice(q);
  if (path.length > 1) path = path.replace(/\/+$/, "") || "/";
  return { path, search: search === "?" ? "" : search, href: `${path}${search === "?" ? "" : search}` };
}

const depth = (): number => {
  const d = (window.history.state as { d?: unknown } | null)?.d;
  return typeof d === "number" && d > 0 ? d : 0;
};

let current: Route = parse(typeof window === "undefined" ? "" : window.location.hash);
/** 되돌아간 뒤 그 칸에 갈아 끼울 주소 (오늘로 돌아갈 때) */
let pending: string | null = null;
let refreshTick = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function sync(scrollTop: boolean): void {
  const next = parse(window.location.hash);
  if (next.href === current.href) return;
  current = next;
  if (scrollTop) window.scrollTo(0, 0);
  emit();
}

/** 주소만 바꾼다(검색 문자열 ?mock= 등은 그대로 둔다) */
const urlOf = (href: string) => `${window.location.pathname}${window.location.search}#${href}`;

/** scrollTop=false: 화면을 맨 위로 올리지 않는다 (next/link의 scroll={false} 자리 — 나 탭의 달 넘기기 · 달력/60갑자 바꾸기) */
export function navigate(href: string, mode: NavMode = "auto", scrollTop = true): void {
  const target = parse(href);
  const d = depth();
  let how = mode;
  if (how === "auto") {
    if (target.href === current.href) return;
    if (target.path === "/") {
      if (d > 0) {
        pending = target.href;
        window.history.go(-d);
        return;
      }
      how = "replace";
    } else if (d === 0) how = "push";
    else how = DOCS.has(target.path) && !DOCS.has(current.path) ? "push" : "replace";
  }
  if (how === "push") window.history.pushState({ d: d + 1 }, "", urlOf(target.href));
  else window.history.replaceState({ d }, "", urlOf(target.href));
  sync(scrollTop);
}

/** 지금 화면의 자료를 다시 읽게 한다 (Next의 router.refresh 자리) */
export function refresh(): void {
  refreshTick += 1;
  emit();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
/** 글(약관·방침) 아래에 살려 둔 화면에게는 그 화면의 주소를 그대로 보여 준다 (screens/Stack.tsx) */
const Pinned = createContext<Route | null>(null);
export const RoutePin = Pinned.Provider;
export function useRoute(): Route {
  const live = useSyncExternalStore(subscribe, () => current);
  return useContext(Pinned) ?? live;
}
export function useRefreshTick(): number {
  return useSyncExternalStore(subscribe, () => refreshTick);
}
export function currentRoute(): Route {
  return current;
}

let installed = false;
/** 앱이 뜰 때 한 번: 뒤로 가기·주소 변화 듣기 + 조각 안의 맨 <a href="/…">를 라우터로 돌리기 */
export function installRouter(): void {
  if (installed) return;
  installed = true;
  if (!window.location.hash) window.history.replaceState({ d: 0 }, "", urlOf("/"));
  current = parse(window.location.hash);

  window.addEventListener("popstate", () => {
    if (pending !== null) {
      const want = pending;
      pending = null;
      if (parse(window.location.hash).href !== want) window.history.replaceState({ d: depth() }, "", urlOf(want));
    }
    sync(false);
  });
  window.addEventListener("hashchange", () => sync(false));

  // 가져다 쓴 조각에는 next/link가 아닌 맨 <a>가 있다(EntryForm의 "/privacy", error.tsx의 "/").
  // 정적 묶음에는 그런 경로의 파일이 없으니 여기서 잡아 해시 이동으로 바꾼다.
  // 바깥 주소(http…)로 나가는 링크는 이 판에서 막는다 — 앱인토스는 미니앱 밖으로 내보내는 링크를 허용하지 않는다.
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.("a[href]");
    if (!a) return;
    const raw = a.getAttribute("href") ?? "";
    if (/^(https?:)?\/\//i.test(raw)) {
      e.preventDefault();
      return;
    }
    if (raw.startsWith("/")) {
      e.preventDefault();
      navigate(raw);
    }
  });
}
