// 명세 71 행사 도장 (2026-12-17 주인 "추천대로" — 6판): 입춘 · 설날에 기록하면 그날 도장 옆에 행사 인장이 하나 더.
// 그날 기록이 하나라도 있으면 받는다. 지난 날을 나중에 채운 기록도 친다(줄 채우기 · 절기 도장과 같은 규칙 — 그날 못 와도 놓치지 않게).
// 날짜는 계산한다: 입춘 = 엔진 절기표(solarTermsOfYear), 설날 = 한국 음력 1월 1일(엔진 lunarToSolar — korean-lunar-calendar, 동경 135°).
// 2027: 입춘 2-04(정미년 첫날), 설날 2-07(중국 음력으로는 2-06이라 lunar-javascript를 쓰면 하루 틀린다).
import { lunarToSolar, solarTermsOfYear } from "@saju/engine";
import { toKo, yearGanji } from "@saju/core-rules";
import { addDays } from "../time";

export type DayEventKey = "ipchun" | "seollal";

/** 행사 날 하나 */
export interface DayEvent {
  key: DayEventKey;
  /** "입춘" · "설날" */
  name: string;
  /** YYYY-MM-DD */
  date: string;
  /** 입춘이면 그날 시작하는 해의 간지 한글("정미"), 설날이면 null */
  yearKo: string | null;
}

const pad = (n: number) => String(n).padStart(2, "0");

function ipchunOf(year: number): string {
  return solarTermsOfYear(year).find((t) => t.ko === "입춘")!.date;
}

function seollalOf(year: number): string | null {
  try {
    const s = lunarToSolar(year, 1, 1, false).outputSolar;
    return `${s.year}-${pad(s.month)}-${pad(s.day)}`;
  } catch {
    return null; // 음력 자료 범위 밖(2050년 뒤)
  }
}

/** 그 양력 해의 행사 날(날짜 순) */
export function eventsOfYear(year: number): DayEvent[] {
  const list: DayEvent[] = [{ key: "ipchun", name: "입춘", date: ipchunOf(year), yearKo: toKo(yearGanji(year)) }];
  const s = seollalOf(year);
  if (s) list.push({ key: "seollal", name: "설날", date: s, yearKo: null });
  return list.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** 그날이 행사 날이면 그 행사, 아니면 null */
export function eventOfDate(date: string): DayEvent | null {
  return eventsOfYear(Number(date.slice(0, 4))).find((e) => e.date === date) ?? null;
}

/** 나 탭 절기 도장판 아래 행사 칸 */
export interface EventCell extends DayEvent {
  /** 그날 기록이 있다 */
  done: boolean;
  /** 아직 오지 않았다 */
  future: boolean;
}

/** 다가오는 행사 날을 미리 보여 주는 폭(오늘부터 이 날수 안) */
export const EVENT_SOON_DAYS = 60;

/**
 * 나 탭 행사 칸: 사주의 해(입춘 from ~ 다음 입춘 전날 to)에 받은 행사 도장 + 오늘부터 두 달 안에 올 행사 날(해가 넘어가도).
 * 지나갔는데 기록이 없는 날은 뺀다(빠짐 · ✕를 보이지 않는다 — 00-톤 v3.59). 그래서 앱을 쓰기 전에 지나간 행사는 보이지 않는다.
 */
export function eventCellsOf(dates: Iterable<string>, from: string, to: string, today: string): EventCell[] {
  const set = new Set(dates);
  const soon = addDays(today, EVENT_SOON_DAYS);
  const y0 = Number(from.slice(0, 4));
  return [...eventsOfYear(y0), ...eventsOfYear(y0 + 1)]
    .map((e) => ({ ...e, done: set.has(e.date), future: e.date > today }))
    .filter((e) => (e.done && e.date >= from && e.date <= to) || (!e.done && e.date >= today && e.date <= soon));
}
