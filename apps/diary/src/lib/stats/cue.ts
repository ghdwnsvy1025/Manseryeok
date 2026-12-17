// 명세 73 오늘 칸 예고 (2026-12-17 주인 "추천대로" — 6판): 오늘 아직 안 썼으면, 오늘 쓰면 무엇이 되는지 오늘 머리 안 작은 띠지 하나로.
// 새 카드나 칸을 만들지 않는다. 쓴 뒤에는 없다(팡이 대신 말한다). 웹 app/page.tsx · 토스 lib/toss/today.ts가 같은 함수를 부른다.
// 고르는 순서: 행사 날 > 판 마지막 칸 > 줄 마지막 칸 > 절기 다섯째 날 > 새 칸 > N번째 도장.
import { GANJI_60 } from "@saju/engine";
import { albumRoundOfCounts, ROW_SIZE } from "./ganji";
import { eventOfDate } from "./events";
import { TERM_NEED, termProgressOf } from "./jeolgi";
import { roundWord } from "./round-word";

export type TodayCueKind = "event" | "board_last" | "row_last" | "term_fifth" | "new" | "nth";

export interface TodayCue {
  kind: TodayCueKind;
  /** 띠지 글 그대로 — "입춘 도장" · "판 마지막 칸" · "줄 마지막 칸" · "대설 다섯째 날" · "새 카드" · "두 바퀴째 새 칸" · "세 번째 도장" */
  text: string;
}

const ORDINAL = ["", "첫", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];
const nthWord = (n: number) => (n <= 10 ? `${ORDINAL[n]} 번째` : `${n}번째`);

export interface CueInput {
  /** 오늘 YYYY-MM-DD */
  today: string;
  /** 오늘 간지 순번 0~59 */
  todayIndex: number;
  /** 지금까지 기록들 — 날짜와 간지 순번 */
  entries: { entry_date: string; day_ganji_index: number }[];
}

/** 오늘 기록이 이미 있으면 null */
export function todayCueOf({ today, todayIndex, entries }: CueInput): TodayCue | null {
  if (entries.some((e) => e.entry_date === today)) return null;

  const event = eventOfDate(today);
  if (event) return { kind: "event", text: `${event.name} 도장` };

  // 오늘 쓰면 오늘 칸의 기록 수가 하나 는다 — 그 뒤의 판으로 본다(lib/stats/ganji.ts rowProgressOf와 같은 규칙)
  const counts = new Map<number, number>();
  for (const e of entries) counts.set(e.day_ganji_index, (counts.get(e.day_ganji_index) ?? 0) + 1);
  const before = albumRoundOfCounts(counts);
  const i = ((todayIndex % GANJI_60.length) + GANJI_60.length) % GANJI_60.length;
  const mine = (counts.get(i) ?? 0) + 1;
  counts.set(i, mine);
  const lowest = albumRoundOfCounts(counts).round - 1;
  const round = mine <= lowest ? mine : lowest + 1;
  const fills = mine === round; // 오늘 도장이 그 바퀴의 빈 칸을 채운다
  if (fills) {
    if (lowest >= round) return { kind: "board_last", text: "판 마지막 칸" };
    const row = Math.floor(i / ROW_SIZE);
    const rowFull = Array.from({ length: ROW_SIZE }, (_, c) => (counts.get(row * ROW_SIZE + c) ?? 0) >= round).every(Boolean);
    if (rowFull) return { kind: "row_last", text: "줄 마지막 칸" };
  }

  const term = termProgressOf(entries.map((e) => e.entry_date), today);
  if (term.count === TERM_NEED - 1) return { kind: "term_fifth", text: `${term.name} 다섯째 날` };

  if (fills) return { kind: "new", text: before.round >= 2 ? `${roundWord(before.round)} 새 칸` : "새 카드" };
  return { kind: "nth", text: `${nthWord(mine)} 도장` };
}
