// 약관·방침(잠깐 펼쳐 읽는 글)을 보던 화면 "위에" 띄운다 — 보던 화면은 숨기기만 하고 살려 둔다.
// 그래서 온보딩·쓰기에서 글을 읽고 돌아와도 적던 값이 남는다(ProfileForm·EntryForm을 고치지 않는다).
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { currentRoute, isDoc, RoutePin, type Route } from "../router";

export function Stack({ route, render }: { route: Route; render: (route: Route) => ReactNode }) {
  const doc = isDoc(route.path);
  // 마지막으로 보던 "글이 아닌" 화면. 글 주소로 바로 열었으면 없다
  const baseRef = useRef<Route | null>(null);
  if (!doc) baseRef.current = route;
  const base = baseRef.current;

  // 보던 화면의 스크롤 자리를 기억했다가 글에서 돌아오면 되돌린다
  const scroll = useRef<{ href: string; y: number }>({ href: "", y: 0 });
  const wasDoc = useRef(doc);
  useEffect(() => {
    const onScroll = () => {
      const at = currentRoute();
      if (!isDoc(at.path)) scroll.current = { href: at.href, y: window.scrollY };
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useLayoutEffect(() => {
    if (wasDoc.current && !doc && scroll.current.href === route.href) window.scrollTo(0, scroll.current.y);
    wasDoc.current = doc;
  }, [doc, route.href]);

  return (
    <>
      {base && (
        // 보일 때는 틀에 끼어들지 않고(contents), 글이 떠 있는 동안은 통째로 숨긴다(hidden)
        <div key="base" className="contents" hidden={doc}>
          <RoutePin value={base}>{render(base)}</RoutePin>
        </div>
      )}
      {doc && render(route)}
    </>
  );
}
