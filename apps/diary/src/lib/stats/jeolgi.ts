// 명세 70 절기 도장 (2026-12-17 주인 "절기 도장 해 줘"): 24절기(약 보름)마다 그 안에서 아무 날이나 다섯 날 쓰면 그 절기 이름 인장.
// 이어서 쓸 필요가 없다 — 하루 빠져도 무너지지 않는 리듬. 지난 날을 나중에 채운 기록도 친다(도장판 줄 채우기와 같은 규칙).
// 절기 날짜는 엔진(solarTermsOfYear)이 해마다 계산한다. 판은 사주의 해(입춘 ~ 다음 입춘 전날) 24칸.
import { solarTermsOfYear } from "@saju/engine";
import { toKo, yearGanji } from "@saju/core-rules";
import { addDays } from "../time";
import { eventCellsOf, type EventCell } from "./events";

/** 한 절기에서 도장을 받는 기록 날 수 */
export const TERM_NEED = 5;

/** 저장한 날(또는 오늘)이 든 절기의 진척 */
export interface TermProgress {
  /** 절기 이름 "대설" */
  name: string;
  /** 이 절기의 첫날(입절일) · 끝날(다음 절기 전날) YYYY-MM-DD */
  from: string;
  to: string;
  /** 이 절기 안에 기록한 날 수 */
  count: number;
  /** 도장 문턱 (TERM_NEED) */
  need: number;
  /** count ≥ need — 이 절기 도장을 받았다 */
  done: boolean;
  /** count === need — 방금 다섯째 날이 찼을 수 있다(팡 축하 후보. 한 번만 축하하는 것은 lib/burst.ts가 기기마다 센다) */
  justDone: boolean;
}

/** 나 탭 절기 도장판의 한 칸 */
export interface TermCell {
  name: string;
  from: string;
  to: string;
  count: number;
  done: boolean;
  /** 오늘이 든 절기 */
  now: boolean;
  /** 아직 오지 않은 절기 */
  future: boolean;
}

/** 나 탭 절기 도장판: 사주의 해(입춘부터) 24칸 */
export interface TermBoard {
  /** 사주의 해(입춘이 든 해) 2026 */
  year: number;
  /** 그 해 간지 한글 "병오" */
  yearKo: string;
  /** 입춘 → 대한 24칸 */
  cells: TermCell[];
  /** 받은 도장 수 */
  done: number;
  /** 명세 71: 이 해의 행사 날(입춘 · 설날) — 받은 것과 아직 오지 않은 것만(지나간 빈 날은 없다) */
  events: EventCell[];
}

const termsOf = (years: number[]) => years.flatMap((y) => solarTermsOfYear(y));

/** 그날이 든 절기의 이름 · 첫날 · 끝날 */
export function termSpanOf(date: string): { name: string; from: string; to: string } {
  const y = Number(date.slice(0, 4));
  const all = termsOf([y - 1, y, y + 1]);
  let i = 0;
  for (let k = 0; k < all.length; k++) if (all[k]!.date <= date) i = k;
  return { name: all[i]!.ko, from: all[i]!.date, to: addDays(all[i + 1]!.date, -1) };
}

function countIn(dates: ReadonlySet<string>, from: string, to: string): number {
  let n = 0;
  for (const d of dates) if (d >= from && d <= to) n++;
  return n;
}

/** dates = 기록한 날들(겹쳐도 된다). date = 저장한 날 또는 오늘 */
export function termProgressOf(dates: Iterable<string>, date: string): TermProgress {
  const span = termSpanOf(date);
  const count = countIn(new Set(dates), span.from, span.to);
  return { ...span, count, need: TERM_NEED, done: count >= TERM_NEED, justDone: count === TERM_NEED };
}

/** 그날이 든 사주의 해 — 입춘 전이면 앞 해 */
export function sajuYearOf(date: string): number {
  const y = Number(date.slice(0, 4));
  const ipchun = solarTermsOfYear(y).find((t) => t.ko === "입춘")!.date;
  return date >= ipchun ? y : y - 1;
}

/** 오늘이 든 사주의 해의 절기 24칸(입춘 → 대한)과 칸마다 기록한 날 수 */
export function termBoardOf(dates: Iterable<string>, today: string): TermBoard {
  const year = sajuYearOf(today);
  const list = termsOf([year, year + 1]);
  const start = list.findIndex((t) => t.ko === "입춘");
  const set = new Set(dates);
  const cells: TermCell[] = [];
  for (let k = 0; k < 24; k++) {
    const t = list[start + k]!;
    const from = t.date;
    const to = addDays(list[start + k + 1]!.date, -1);
    const count = countIn(set, from, to);
    cells.push({ name: t.ko, from, to, count, done: count >= TERM_NEED, now: from <= today && today <= to, future: from > today });
  }
  const last = cells[cells.length - 1]!;
  return { year, yearKo: toKo(yearGanji(year)), cells, done: cells.filter((c) => c.done).length, events: eventCellsOf(set, cells[0]!.from, last.to, today) };
}
