// 빠뜨린 날 알림 (2026-11-21 그릴링 Q4·Q6, 명세 55). 순수 함수 — 오늘 화면이 한 줄을 낼지 정한다.
//   yesterday: 어제가 비어 있다 → "어제는 비어 있어요. 어제 것도 남길까요?" (어제 하루만 알린다)
//   long:      마지막 기록이 7일 넘게 전이다 → "오랜만이에요. 오늘부터 다시 쌓아요" (빈 날을 채우라고 하지 않는다)
// 나무라지 않는다 — 한 줄 글자뿐이고, 기록이 하나도 없는 사람과 새벽 "어젯밤" 안내(carry)가 떠 있을 때는 내지 않는다.
import { addDays } from "./time";

/** 이만큼 넘게 비면 "오랜만" */
export const LONG_GAP_DAYS = 7;

export type GapNotice = { kind: "yesterday"; date: string } | { kind: "long"; days: number } | null;

const dayDiff = (a: string, b: string): number => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

/**
 * @param entryDates 내 기록 날짜들(YYYY-MM-DD, 차례 무관)
 * @param carry 새벽 4시 전 "어젯밤" 안내가 떠 있는가 — 그때는 그 안내가 같은 일을 한다
 */
export function gapNotice(entryDates: readonly string[], today: string, carry: boolean): GapNotice {
  if (carry) return null;
  const past = entryDates.filter((d) => d < today);
  if (past.length === 0) return null; // 처음 온 사람(오늘 것만 있거나 하나도 없음)에게는 빠뜨린 날이 없다
  const last = past.reduce((a, b) => (a > b ? a : b));
  const days = dayDiff(today, last);
  if (days <= 1) return null; // 어제 썼다
  // 오래 비운 사람: 오늘 이미 썼으면 "오랜만"도 "어제"도 내지 않는다(다시 시작한 날이다)
  if (days > LONG_GAP_DAYS) return entryDates.includes(today) ? null : { kind: "long", days };
  return { kind: "yesterday", date: addDays(today, -1) };
}
