"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import { todayKST } from "@/lib/time";
import type { FlowArea, FlowLevel, YearFlow } from "@/lib/saju/yearFlow";

/**
 * 오늘 탭 "올해 흐름" — 접힌 띠 한 줄 → 누르면 열두 달 얼굴 달력 (명세 68, 2026-12-16 주인 "추천대로" · "좋고 안좋은 표시가 더 잘 보였으면").
 * 웹 app/page.tsx와 토스 screens/Today.tsx가 같이 쓴다(운세 카드 바로 아래). 자료는 lib/saju/yearFlow.ts yearFlowOf — 모델 호출 없음, 점수 없음.
 *   띠(버튼): 그 해 60갑자 카드 작게 | "2027 정미년" + 이번 달 표시(◎ 좋음 · △ 조심 · 보통) / 올해의 이름 | 꺾쇠. 기본 접힘, 이 화면 안에서만 기억.
 *   펼친 안(명세 67 2판 그대로, 머리는 띠가 말하므로 되풀이하지 않는다):
 *     올해 "좋은 것 / 조심할 것" 낱말 두 줄(빈 줄은 줄째 없음) → 달마다 4 × 3 얼굴 칸 → 풀이 줄 → 범례.
 *     칸 = 얼굴 + 칸 이름 + 기호와 낱말("◎ 좋음" · "△ 조심", 보통은 빈 줄). 늘 한 칸이 골라져 있다(이번 달, 없으면 첫 칸).
 * 문장 풀이 · 막대 · 순위 없음. 모양은 디자이너(.year-flow*).
 */

const LEVEL_WORD: Record<FlowLevel, string> = { good: "좋음", normal: "보통", caution: "조심" };

/** ◎ 좋음 · △ 조심 — 글꼴마다 모양이 달라지지 않게 직접 그린다. 색은 글자색을 따른다 */
function Sign({ kind, size = 16 }: { kind: "good" | "caution"; size?: number }) {
  return (
    <svg className="year-flow__sign" viewBox="0 0 12 12" width={size} height={size} aria-hidden focusable="false">
      {kind === "good" ? (
        <>
          <circle cx="6" cy="6" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="6" cy="6" r="1.9" fill="currentColor" />
        </>
      ) : (
        <path d="M6 1.9 10.9 10.4H1.1Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      )}
    </svg>
  );
}

/** 낱말 줄 하나: 줄 이름 | 영역 낱말들. 빈 목록이면 줄째 없다 */
function AreaRow({ kind, areas }: { kind: "good" | "caution"; areas: readonly FlowArea[] }) {
  if (areas.length === 0) return null;
  return (
    <div className="year-flow__row" data-kind={kind}>
      <dt className="year-flow__row-name">{kind === "good" ? "좋은 것" : "조심할 것"}</dt>
      <dd className="year-flow__chips">
        {areas.map((a) => (
          <span key={a} className="year-flow__chip">
            <Sign kind={kind} />
            {a}
          </span>
        ))}
      </dd>
    </div>
  );
}

export function YearFlowCard({ flow }: { flow: YearFlow | null }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number>(flow?.now ?? 0);
  if (!flow) return null;
  const month = flow.months[picked] ?? flow.months[0];
  const hasYearSigns = flow.good.length > 0 || flow.caution.length > 0;
  // 이번 달 표시: 12월에 다음 해를 볼 때(now 없음) · 판정이 없는 달은 없다
  const nowLevel = flow.now === null ? null : (flow.months[flow.now]?.level ?? null);
  // 12월에는 다음 해를 보여 준다 — "2027 정미년"만 있으면 올해로 읽혀 "내년"을 붙인다 (디자이너 제안, 2026-12-16)
  const next = flow.year > Number(todayKST().slice(0, 4));
  return (
    <section className="year-flow card-light card-paper" id="year-flow" aria-label={`${next ? "내년 " : ""}${flow.year}년 흐름`} data-open={open ? "" : undefined}>
      <button
        type="button"
        className="year-flow__band"
        aria-expanded={open}
        aria-controls="year-flow-panel"
        onClick={() => {
          if (!open) track("year_flow_open"); // 펼칠 때만 한 번씩
          setOpen(!open);
        }}
      >
        <img src={`/cards-square/${flow.ganjiKo}.webp?v=2`} alt="" width={40} height={40} className="year-flow__card" />
        <span className="year-flow__titles">
          {/* 가운뎃점 대신 간격(톤 v3.13) */}
          <span className="year-flow__eyebrow">
            <span>
              {next && "내년 "}
              {flow.year} {flow.ganjiKo}년
            </span>
            {nowLevel && (
              <span className="year-flow__now" data-level={nowLevel}>
                {nowLevel !== "normal" && <Sign kind={nowLevel} size={14} />}
                이번 달 {LEVEL_WORD[nowLevel]}
              </span>
            )}
          </span>
          <span className="year-flow__name">{flow.name}</span>
        </span>
        <svg className="year-flow__chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden focusable="false">
          <path d="M2.5 4.25 6 7.75l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="year-flow__panel" id="year-flow-panel" hidden={!open}>
      {hasYearSigns && (
        <dl className="year-flow__rows year-flow__rows--year">
          <AreaRow kind="good" areas={flow.good} />
          <AreaRow kind="caution" areas={flow.caution} />
        </dl>
      )}

      <div className="year-flow__months">
        <h3 className="year-flow__months-title">달마다</h3>
        <ul className="year-flow__grid">
          {flow.months.map((m, i) => {
            const on = i === picked;
            const word = m.level ? `, ${LEVEL_WORD[m.level]}` : "";
            return (
              <li key={m.start}>
                <button
                  type="button"
                  className="year-flow__cell"
                  data-level={m.level ?? undefined}
                  data-now={flow.now === i ? "" : undefined}
                  aria-pressed={on}
                  aria-controls="year-flow-detail"
                  aria-label={`${m.label} ${m.term} 달${word}${flow.now === i ? ", 이번 달" : ""}`}
                  onClick={() => {
                    setPicked(i);
                    track("year_flow_month_open", { term: m.term, level: m.level }); // "month"는 analytics BLOCK이 지우는 이름이라 절기 이름으로
                  }}
                >
                  <img src={m.faceSrc} alt="" width={44} height={44} loading="lazy" decoding="async" className="year-flow__face" />
                  <span className="year-flow__cell-name">{m.label}</span>
                  {/* 기호 + 낱말: 색만으로 말하지 않는다. 보통 · 판정 없음은 빈 줄(칸 높이는 같다) */}
                  <span className="year-flow__cell-level" aria-hidden>
                    {(m.level === "good" || m.level === "caution") && (
                      <>
                        <Sign kind={m.level} />
                        {LEVEL_WORD[m.level]}
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {month && (
          // key로 다시 그려 글이 짧게(120ms) 바뀐다
          <div className="year-flow__detail" id="year-flow-detail" aria-live="polite">
            <div key={month.start} className="year-flow__detail-in">
              <p className="year-flow__detail-head">
                <strong className="year-flow__detail-term">{month.term} 달</strong>
                {flow.now === picked && <span className="year-flow__detail-now">이번 달</span>}
                {month.level && (
                  <span className="year-flow__detail-level" data-level={month.level}>
                    {month.level !== "normal" && <Sign kind={month.level} />}
                    {LEVEL_WORD[month.level]}
                  </span>
                )}
              </p>
              <p className="year-flow__detail-when">
                <span>{month.range}</span> <span>{month.ganjiKo}월</span>
              </p>
              {month.good.length > 0 || month.caution.length > 0 ? (
                <dl className="year-flow__rows">
                  <AreaRow kind="good" areas={month.good} />
                  <AreaRow kind="caution" areas={month.caution} />
                </dl>
              ) : (
                month.level && <p className="year-flow__detail-empty">특별한 일 없는 달이에요</p>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="year-flow__note">
        <span className="year-flow__legend" data-kind="good">
          <Sign kind="good" size={14} />
          좋음
        </span>
        <span className="year-flow__legend" data-kind="caution">
          <Sign kind="caution" size={14} />
          조심
        </span>
        <span>사주로 본 예상이에요</span>
      </p>
      </div>
    </section>
  );
}
