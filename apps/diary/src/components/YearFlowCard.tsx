"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import type { FlowArea, FlowLevel, YearFlow } from "@/lib/saju/yearFlow";

/**
 * 나 탭 "올해 흐름" 낱장 — 2판 "열두 달 얼굴 달력" (명세 67, 2026-12-16 주인 "글보다 그림이나 도표, 기호로 · 월운도").
 * 웹 me/page.tsx와 토스 screens/Me.tsx가 같이 쓴다. 자료는 lib/saju/yearFlow.ts yearFlowOf — 모델 호출 없음, 점수 없음.
 *   머리: 그 해 60갑자 카드 + 올해의 이름.
 *   올해: "좋은 것 / 조심할 것" 영역 낱말 두 줄(빈 줄은 줄째 없음).
 *   달마다: 4 × 3 칸에 그 달 간지의 얼굴. 칸 테두리와 모서리 기호로 좋음(◎ 굵은 실선) · 보통(옅은 선) · 조심(△ 점선).
 *   칸을 누르면 달력 아래 풀이 줄이 그 달로 바뀐다. 늘 한 칸이 골라져 있다(이번 달, 없으면 첫 칸).
 * 문장 풀이 · 막대 · 순위 없음. 모양은 디자이너(.year-flow*).
 */

const LEVEL_WORD: Record<FlowLevel, string> = { good: "좋음", normal: "보통", caution: "조심" };

/** ◎ 좋음 · △ 조심 — 글꼴마다 모양이 달라지지 않게 직접 그린다. 색은 글자색을 따른다 */
function Sign({ kind }: { kind: "good" | "caution" }) {
  return (
    <svg className="year-flow__sign" viewBox="0 0 12 12" width="12" height="12" aria-hidden focusable="false">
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
  const [picked, setPicked] = useState<number>(flow?.now ?? 0);
  if (!flow) return null;
  const month = flow.months[picked] ?? flow.months[0];
  const hasYearSigns = flow.good.length > 0 || flow.caution.length > 0;
  return (
    <section className="year-flow card-light card-paper" id="year-flow" aria-labelledby="year-flow-title">
      <div className="year-flow__head">
        <img src={`/cards-square/${flow.ganjiKo}.webp?v=2`} alt="" width={72} height={72} className="year-flow__card" />
        <div className="year-flow__titles">
          {/* 가운뎃점 대신 간격(톤 v3.13) — 두 덩이가 좁으면 줄째 넘어간다 */}
          <p className="year-flow__eyebrow">
            <span>
              {flow.year} {flow.ganjiKo}년
            </span>{" "}
            <span>{flow.nickname}</span>
          </p>
          <h2 id="year-flow-title" className="year-flow__name">
            {flow.name}
          </h2>
        </div>
      </div>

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
                  {(m.level === "good" || m.level === "caution") && (
                    <span className="year-flow__mark">
                      <Sign kind={m.level} />
                    </span>
                  )}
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
          <Sign kind="good" />
          좋음
        </span>
        <span className="year-flow__legend" data-kind="caution">
          <Sign kind="caution" />
          조심
        </span>
        <span>사주로 본 예상이에요</span>
      </p>
    </section>
  );
}
