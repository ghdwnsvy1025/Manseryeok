import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";
import { navigate } from "../router";

// next/link 자리: 가져다 쓴 조각의 <Link href="/write">가 해시 라우터(#/write)로 간다.
// replace를 주면 히스토리를 쌓지 않고, 안 주면 라우터가 정한다(router.ts 머리말의 깊이 규칙).
type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; prefetch?: boolean | null; scroll?: boolean; replace?: boolean; children?: ReactNode };
export default function Link({ href: raw, prefetch: _p, scroll, replace, onClick, children, ...rest }: Props) {
  // 주소 끝의 #자리표(나 탭 칩의 "/me?m=…&fd=…#me-records")는 해시 라우터에서 쓸 수 없다 — 떼고 간다(그 자리는 이미 화면에 보인다)
  const cut = raw.indexOf("#");
  const href = cut < 0 ? raw : raw.slice(0, cut);
  return (
    <a
      href={`#${href}`}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        // scroll={false}(달 넘기기 · 달력/60갑자 바꾸기)면 화면을 맨 위로 올리지 않는다
        navigate(href, replace ? "replace" : "auto", scroll !== false);
      }}
    >
      {children}
    </a>
  );
}

/** 아래 탭(BottomNav)이 쓴다 — 여기서는 화면이 바로 바뀌므로 기다리는 동안이 없다 */
export function useLinkStatus(): { pending: boolean } {
  return { pending: false };
}
