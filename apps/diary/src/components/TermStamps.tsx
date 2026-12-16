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
      <p className="term-board__rule">보름마다 아무 날이나 다섯 날 쓰면 절기 도장이 찍혀요.</p>
    </section>
  );
}
