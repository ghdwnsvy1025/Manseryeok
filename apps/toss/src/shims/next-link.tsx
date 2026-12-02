import type { AnchorHTMLAttributes, ReactNode } from "react";

// 시험용 대역: next/link 자리. 본 작업에서는 화면 전환 라우터의 링크로 바뀐다
type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; prefetch?: boolean; scroll?: boolean; replace?: boolean; children?: ReactNode };
export default function Link({ href, prefetch: _p, scroll: _s, replace: _r, children, ...rest }: Props) {
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}
