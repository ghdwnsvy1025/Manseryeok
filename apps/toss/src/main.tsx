import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { FortuneCard } from "@/components/FortuneCard";
import type { FortuneContent } from "@/lib/fortune/types";
import fixture from "./fixtures/fortune.json";
import "./styles.css";

/**
 * 앱인토스 기술 시험 (2026-12-02): 사주 일기의 운세 카드를 서버 없이, 정적 묶음으로 그릴 수 있는가.
 * 값은 가상 인물의 재료(fixtures/fortune.json — 모델 호출 없이 만든 틀 글)다.
 */
function TossKey() {
  // 토스 앱 안에서만 값이 나온다. 브라우저에서는 실패하는 것이 정상 — 그 사실을 그대로 보여 준다
  const [state, setState] = useState("확인 중");
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const sdk = await import("@apps-in-toss/web-framework");
        const r = await sdk.getAnonymousKey();
        if (!alive) return;
        setState(r && typeof r === "object" && "hash" in r ? `식별키 받음 (${String(r.hash).slice(0, 6)}…)` : `식별키 없음 (${String(r)})`);
      } catch (e) {
        if (alive) setState(`토스 앱 밖 (${e instanceof Error ? e.message.slice(0, 60) : "오류"})`);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  return <p className="text-[12px] text-muted">토스 사용자 식별: {state}</p>;
}

function App() {
  const f = fixture as unknown as { fortune: FortuneContent; ganjiKo: string; version: string; date: string };
  return (
    <main className="mx-auto flex max-w-[480px] flex-col gap-5 px-4 pb-16 pt-6">
      <header>
        <p className="text-sm text-muted">앱인토스 기술 시험</p>
        <h1 className="mt-1 font-serif text-[24px] leading-snug">12월 2일, 오늘의 운세</h1>
      </header>
      <FortuneCard fortune={f.fortune} dateLabel="12월 2일" ganjiKo={f.ganjiKo} canVote vote={null} defaultOpen version={f.version} variant="seal" theme="blend" recall={null} />
      <TossKey />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
