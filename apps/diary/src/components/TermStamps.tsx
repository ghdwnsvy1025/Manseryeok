import type { TermBoard } from "@/lib/stats/jeolgi";

/**
 * 명세 70 절기 도장판 (2026-12-17 주인 "절기 도장 해 줘") — 나 탭 달력 아래. 웹 me/page.tsx · 토스 screens/Me.tsx가 같이 쓴다(훅 없음).
 * 사주의 해(입춘 → 대한) 24칸. 받은 절기 = 송명 두 글자 인장, 오늘이 든 절기 = 이름 + 다섯 칸 점, 나머지 = 빈 칸(빨강 · "빠짐" 같은 말 없음).
 * 모양은 디자이너(.term-board*).
 */
export function TermStamps({ board }: { board: TermBoard }) {
  const label = `${board.yearKo}년 절기 도장`;
  return (
    <section className="term-board" aria-label={label}>
      <p className="term-board__head">
        <span className="term-board__title">{label}</span>
        <span className="term-board__count">{board.done} / 24</span>
      </p>
      <ol className="term-board__cells">
        {board.cells.map((c) => {
          const n = Math.min(c.count, 5);
          return (
            <li
              key={c.from}
              className="term-board__cell"
              data-done={c.done ? "" : undefined}
              data-now={c.now ? "" : undefined}
              data-future={c.future ? "" : undefined}
              aria-label={c.done ? `${c.name} 도장을 받았어요` : c.now ? `${c.name} 다섯 날 중 ${n}날` : c.name}
            >
              <span className="term-board__name" aria-hidden>
                {c.name}
              </span>
              {c.now && !c.done && (
                <span className="term-board__dots" aria-hidden>
                  {Array.from({ length: 5 }, (_, i) => (
                    <span key={i} data-on={i < n ? "" : undefined} />
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {/* 명세 71: 이 해의 행사 날(입춘 · 설날) — 받은 것과 아직 오지 않은 것만. 그날 기록이 있으면 인장 */}
      {board.events.length > 0 && (
        <ul className="term-board__events" aria-label="행사 도장">
          {board.events.map((e) => (
            <li key={e.date} className="term-board__event" data-done={e.done ? "" : undefined} data-event={e.key} aria-label={e.done ? `${e.name} 도장을 받았어요` : `${e.name} ${Number(e.date.slice(5, 7))}월 ${Number(e.date.slice(8))}일`}>
              <span className="term-board__event-name" aria-hidden>
                {e.name}
              </span>
              <span className="term-board__event-date" aria-hidden>
                {Number(e.date.slice(5, 7))}월 {Number(e.date.slice(8))}일
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="term-board__rule">보름마다 아무 날이나 다섯 날 쓰면 절기 도장이 찍혀요.</p>
      {/* 명세 71: 행사 칸이 있을 때만 규칙 한 줄 더(풀이 · 덕담 아님 — 받는 법만) */}
      {board.events.length > 0 && <p className="term-board__rule">{board.events.map((e) => e.name).join("과 ")}에 쓰면 그날 도장이 하나 더 찍혀요.</p>}
    </section>
  );
}
