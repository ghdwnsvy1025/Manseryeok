"use client";
// "예상은 맞았을까?" 낱장의 안 (명세 60 → 66: 토스판 screens/VersusWords.tsx에서 옮겨 왔다 — 웹과 토스가 같이 쓴다. 옛 VersusAnswer · VersusDays · VersusMark는 지웠다).
// 2026-12-07 주인 결정: 운을 좋고 나쁨의 높낮이나 채점처럼 보이게 하지 않는다.
//   - 좋을 날로 본 날만 견준다 — 칸 하나, 날 목록에도 그날들만.
//   - 채점 기호(○ △ ✕)를 쓰지 않고 말로 보인다: 비슷했어요 · 조금 달랐어요 · 달랐어요. 기호 범례 줄도 없다.
//   - 날 목록의 결과는 작은 글자 딱지(자주 고른 기분의 낱말 칩과 같은 재료 .metric__chip). 셋이 같은 색이다 — 결과를 색으로 좋고 나쁨처럼 강조하지 않는다.
//   - 모두 좋을 날이라 "예상" 열이 필요 없다: 날짜 · 결과 딱지 · 내 행복도 도장 세 열.
// 읽어 주는 큰 문장(versus.sentences)은 쓰지 않는다 — 칸의 글이 그대로 읽힌다. 백분율 · "적중" · 운세 점수 숫자도 없다.
import { useState } from "react";
import { openDay } from "@/components/DaySheet";
import { happinessTier } from "@/lib/entry";
import type { ForecastVersus, VersusDay } from "@/lib/stats/insight";

type Result = VersusDay["result"];

/** 명세 60의 말 셋 */
const WORD: Record<Result, string> = { same: "비슷했어요", between: "조금 달랐어요", opposite: "달랐어요" };

const FIRST = 7;
/** "2026-11-23" → "11.23" */
const shortDate = (date: string): string => `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`;

export function VersusWords({ versus }: { versus: ForecastVersus }) {
  const [all, setAll] = useState(false);
  const days = versus.days.filter((d) => d.band === "좋음");
  if (days.length === 0) {
    return (
      <div className="answer">
        <p className="answer__lead" data-empty="">
          아직 견줄 날이 없어요. 운세를 본 날에 기록을 남기면 쌓여요
        </p>
      </div>
    );
  }
  const count = (r: Result) => days.filter((d) => d.result === r).length;
  const n = { same: count("same"), between: count("between"), opposite: count("opposite") };
  // "1일은 조금 달랐어요, 2일은 달랐어요"
  const off = [n.between > 0 ? `${n.between}일은 ${WORD.between}` : null, n.opposite > 0 ? `${n.opposite}일은 ${WORD.opposite}` : null].filter((x): x is string => x !== null).join(", ");
  const shown = all ? days : days.slice(0, FIRST);
  return (
    <div className="answer answer--versus">
      <ul className="versus-cells versus-cells--one">
        <li className="versus-cell" data-kind="good">
          <span className="versus-cell__head">좋을 날로 본 {days.length}일</span>
          <span className="versus-cell__big">
            <b>{n.same}일</b> {WORD.same}
          </span>
          {off && <span className="versus-cell__off">{off}</span>}
        </li>
      </ul>
      <p className="answer__note">예상과 내 행복도를 나란히 본 거예요</p>
      <div className="versus-table versus-table--words">
        <p className="versus-table__head" aria-hidden>
          <span>날짜</span>
          <span>예상과 견주면</span>
          <span>내 행복도</span>
        </p>
        <ol className="versus-table__rows">
          {shown.map((d) => (
            <li key={d.date}>
              <button type="button" className="versus-table__row" aria-haspopup="dialog" aria-label={`${shortDate(d.date)}, 좋을 날로 봤어요. 내 행복도 ${d.happiness}. 예상과 ${WORD[d.result]}`} onClick={() => openDay(d.date)}>
                <span className="versus-table__date">{shortDate(d.date)}</span>
                <span className="versus-table__word">
                  <span className="metric__chip">{WORD[d.result]}</span>
                </span>
                <span className="versus-table__stamp" data-tier={happinessTier(d.happiness)}>
                  {d.happiness}
                </span>
              </button>
            </li>
          ))}
        </ol>
        {days.length > FIRST && !all && (
          <button type="button" className="versus-table__more tap" onClick={() => setAll(true)}>
            더 보기 <small>{days.length - FIRST}일</small>
          </button>
        )}
      </div>
    </div>
  );
}
