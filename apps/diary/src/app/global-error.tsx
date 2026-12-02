"use client";

import { useEffect } from "react";

/**
 * 뼈대(layout)까지 그리지 못했을 때의 마지막 화면 (2026-12-02). 앱의 스타일시트가 없을 수 있어 글과 버튼만, 인라인 스타일로.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("전체 화면 오류", error);
  }, [error]);

  return (
    <html lang="ko">
      <body style={{ margin: 0, background: "#f3e7c9", color: "#2a2418", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 420, margin: "0 auto", padding: "72px 24px", textAlign: "center" }}>
          <h1 style={{ fontSize: 22, lineHeight: 1.4, margin: 0 }}>화면을 불러오지 못했어요</h1>
          <p style={{ fontSize: 15, lineHeight: 1.6, opacity: 0.75, margin: "12px 0 24px" }}>잠시 뒤 다시 눌러 주세요. 적어 둔 기록은 그대로 있어요.</p>
          <button
            type="button"
            onClick={() => reset()}
            style={{ width: "100%", height: 52, border: 0, borderRadius: 12, background: "#d9a62e", color: "#2a2418", fontSize: 16, fontWeight: 700 }}
          >
            다시 시도
          </button>
          <p style={{ marginTop: 16 }}>
            <a href="/" style={{ fontSize: 14, color: "#2a2418" }}>
              오늘 화면으로
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
