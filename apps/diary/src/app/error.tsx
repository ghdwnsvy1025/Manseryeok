"use client";

import { useEffect } from "react";

/**
 * 화면 하나가 그려지다 실패했을 때 (2026-12-02 출시 전 점검).
 * 전에는 오류 경계가 없어 DB 읽기 하나만 실패해도 로그인한 사람이 Next 기본 영어 화면("Application error")을 봤다.
 * - 배포 직후 열려 있던 앱은 옛 파일(청크 · 서버 액션)을 찾다 실패한다 → 한 번만 스스로 새로 고친다.
 * - 그 밖에는 다시 시도 버튼. 모양은 이미 있는 카드 · 금색 버튼 클래스만 쓴다(새 CSS 없음 — 다듬기는 디자인 쪽).
 */
const RELOAD_KEY = "err-reloaded-at";

export default function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("화면 오류", error);
    const stale = /ChunkLoadError|Loading chunk|Failed to find Server Action|dynamically imported module/i.test(`${error?.name} ${error?.message}`);
    if (!stale) return;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
      if (Date.now() - last < 30_000) return; // 방금 새로 고쳤는데 또 실패 — 되풀이하지 않는다
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }, [error]);

  return (
    <main className="flex flex-col gap-5 pt-10">
      <section className="card-frame card-light card-paper flex flex-col gap-3 px-5 py-6 text-center">
        <h1 className="font-serif text-[22px] leading-snug">화면을 불러오지 못했어요</h1>
        <p className="text-[15px] text-muted">잠시 뒤 다시 눌러 주세요. 적어 둔 기록은 그대로 있어요.</p>
        <button type="button" onClick={() => reset()} className="gold-plate mt-2 flex h-13 items-center justify-center rounded-xl text-[16px] font-bold text-gold-ink">
          다시 시도
        </button>
        <a href="/" className="tap text-sm text-muted underline underline-offset-4">
          오늘 화면으로
        </a>
      </section>
    </main>
  );
}
