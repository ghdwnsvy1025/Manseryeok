import Link from "next/link";
import type { ReactNode } from "react";

/**
 * 개인정보처리방침 · 이용약관의 공통 틀 (2026-12-02 출시 전 점검).
 * 글만 있는 화면 — 로그인도, 익명 계정도 필요 없다(AnonBoot · BottomNav가 이 경로를 건너뛴다).
 * 모양은 이미 있는 카드 · 글자 클래스만 쓴다(새 CSS 없음).
 * 명세 66: corner — 오른쪽 위 닫기(X) 단추 자리. 웹 방침 · 약관이 <CornerClose to="back" />을 넘긴다(토스판은 셸이 그려서 넘기지 않는다).
 */
export function LegalPage({ title, effective, corner, children }: { title: string; effective: string; corner?: ReactNode; children: ReactNode }) {
  return (
    <main className={`flex flex-col gap-5 pb-10${corner ? " relative" : ""}`} data-corner={corner ? "close" : undefined}>
      {corner}
      <header>
        <p className="text-sm text-muted">사주카우 일기</p>
        <h1 className="mt-1 font-serif text-[26px] leading-snug">{title}</h1>
        <p className="mt-2 text-sm text-muted">시행일 {effective}, 운영 사주카우</p>
      </header>
      <section className="card-frame card-light card-paper flex flex-col gap-7 px-5 py-6">{children}</section>
      <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted" aria-label="다른 안내">
        <Link href="/privacy" className="tap underline underline-offset-4">
          개인정보처리방침
        </Link>
        <Link href="/terms" className="tap underline underline-offset-4">
          이용약관
        </Link>
        <Link href="/" className="tap underline underline-offset-4">
          오늘 화면으로
        </Link>
      </nav>
    </main>
  );
}

/** 한 묶음: 소제목 + 문단들 */
export function LegalBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-[17px] font-bold leading-snug">{title}</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-[1.7]">{children}</div>
    </div>
  );
}

/** 문의처 — 카카오톡 채널 (바이럴 config kakaoChannelUrl과 같은 채널) */
export const CONTACT_URL = "https://pf.kakao.com/_WJJxiX";
export function ContactLink() {
  return (
    <a href={CONTACT_URL} target="_blank" rel="noopener noreferrer" className="tap underline underline-offset-4">
      카카오톡 채널 사주카우
    </a>
  );
}
