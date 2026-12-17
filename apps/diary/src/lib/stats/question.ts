// 명세 75 (2026-12-17 주인 "올리기전에 7판 먼저 추천대로 해줘"): 오늘의 질문 + 60일 전 같은 날.
// 60갑자마다 기록 질문 하나. 같은 일진 날은 60일마다 돌아오므로, 그때 내가 쓴 한 줄을 나란히 보여 준다.
// 기록 질문이다 — 운세 · 흉 · 점수 · 조심 말은 넣지 않는다. 답은 안 써도 된다.
// 천간마다 결이 하나(갑 처음 · 을 맞춤 · 병 밝음 · 정 따뜻함 · 무 꾸준함 · 기 챙김 · 경 정함 · 신 작은 발견 · 임 새로 앎 · 계 쉼).
// 지난 한 줄(note)은 화면에만 간다. 운세(AI) 글감에는 넣지 않는다.
import { parseYmd } from "../time";

/** 갑자 = 0 … 계해 = 59 */
export const DAY_QUESTIONS: readonly string[] = [
  "오늘 처음 해 본 일은?", // 0 갑자
  "오늘 고마웠던 사람은?", // 1 을축
  "오늘 몸이 가장 가벼웠던 때는?", // 2 병인
  "오늘 들은 따뜻한 말은?", // 3 정묘
  "오늘 끝까지 해낸 일은?", // 4 무진
  "오늘 나를 위해 한 일은?", // 5 기사
  "오늘 정한 일은?", // 6 경오
  "오늘 새로 눈에 띈 작은 것은?", // 7 신미
  "오늘 새로 알게 된 것은?", // 8 임신
  "오늘 조용히 쉰 때는?", // 9 계유
  "오늘 새로 시작한 일은?", // 10 갑술
  "오늘 남에게 맞춰 준 일은?", // 11 을해
  "오늘 크게 웃은 일은?", // 12 병자
  "오늘 마음이 놓였던 때는?", // 13 정축
  "오늘 꾸준히 이어 간 일은?", // 14 무인
  "오늘 챙겨 준 사람은?", // 15 기묘
  "오늘 덜어 낸 일은?", // 16 경진
  "오늘 꼼꼼하게 한 일은?", // 17 신사
  "오늘 가장 많이 한 생각은?", // 18 임오
  "오늘 마신 것 중 좋았던 것은?", // 19 계미
  "오늘 처음 가 본 곳이나 처음 먹어 본 것은?", // 20 갑신
  "오늘 계획과 달라진 일은?", // 21 을유
  "오늘 가장 밝았던 순간은?", // 22 병술
  "오늘 건넨 말 중 기억나는 것은?", // 23 정해
  "오늘 미루지 않고 한 일은?", // 24 무자
  "오늘 정리한 것은?", // 25 기축
  "오늘 용기 낸 일은?", // 26 경인
  "오늘 고치거나 다듬은 것은?", // 27 신묘
  "오늘 오랜만에 연락한 사람은?", // 28 임진
  "오늘 혼자 있던 시간에 한 일은?", // 29 계사
  "오늘 내가 먼저 꺼낸 말이나 일은?", // 30 갑오
  "오늘 부드럽게 넘긴 일은?", // 31 을미
  "오늘 재미있었던 일은?", // 32 병신
  "오늘 맛있게 먹은 것은?", // 33 정유
  "오늘 지킨 약속은?", // 34 무술
  "오늘 가장 편했던 자리는?", // 35 기해
  "오늘 가장 잘한 선택은?", // 36 경자
  "오늘 들은 소리 중 기억나는 것은?", // 37 신축
  "오늘 해 보고 싶어진 일은?", // 38 임인
  "오늘 내려놓은 일은?", // 39 계묘
  "오늘 해 보기로 마음먹은 일은?", // 40 갑진
  "오늘 누군가에게 배운 것은?", // 41 을사
  "오늘 햇빛을 본 때는?", // 42 병오
  "오늘 마음이 따뜻해진 일은?", // 43 정미
  "오늘 가장 오래 붙잡고 있던 일은?", // 44 무신
  "오늘 아낀 것은? (돈 · 시간 · 힘)", // 45 기유
  "오늘 분명하게 말한 일은?", // 46 경술
  "오늘 사거나 받은 것은?", // 47 신해
  "오늘 읽거나 본 것 중 기억나는 것은?", // 48 임자
  "오늘 잠들기 전에 하고 싶은 일은?", // 49 계축
  "오늘 아침 가장 먼저 한 일은?", // 50 갑인
  "오늘 눈에 들어온 풀 · 꽃 · 나무는?", // 51 을묘
  "오늘 남에게 보여 주고 싶었던 것은?", // 52 병진
  "오늘 오래 생각한 사람은?", // 53 정사
  "오늘 걸은 길 중 기억나는 곳은?", // 54 무오
  "오늘 몸을 위해 한 일은?", // 55 기미
  "오늘 빨리 끝낸 일은?", // 56 경신
  "오늘 깔끔하게 마무리한 일은?", // 57 신유
  "요즘 기다리는 일은?", // 58 임술
  "오늘 하루를 한 단어로 하면?", // 59 계해
];

/** 그날 일진(60갑자 순번)의 질문 */
export function questionOf(ganjiIndex: number): string {
  return DAY_QUESTIONS[((ganjiIndex % 60) + 60) % 60]!;
}

/** 화면에 쓰는 질문 한 벌 — 띠 글자("갑자일의 질문")와 질문 */
export interface DayQuestion {
  tag: string;
  text: string;
}

export function dayQuestionOf(ganjiKo: string, ganjiIndex: number): DayQuestion {
  return { tag: `${ganjiKo}일의 질문`, text: questionOf(ganjiIndex) };
}

/** 60일 전 같은 날 — 그날 내가 쓴 한 줄 */
export interface LookBack {
  /** 오늘에서 며칠 전인지(60의 배수) */
  daysAgo: number;
  ganjiKo: string;
  note: string;
}

/** 오늘 전 가장 최근의 같은 일진 기록 날. 없으면 null */
export function lookBackDateOf(entries: readonly { entry_date: string; day_ganji_index: number }[], today: string, todayIndex: number): string | null {
  let best: string | null = null;
  for (const e of entries) if (e.day_ganji_index === todayIndex && e.entry_date < today && (best === null || e.entry_date > best)) best = e.entry_date;
  return best;
}

/** 두 날짜 사이 날 수(to − from) */
export function daysBetween(from: string, to: string): number {
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000);
}

/** 그날 한 줄이 있으면 LookBack. 공백뿐이면 null */
export function lookBackOf(date: string | null, note: string | null | undefined, today: string, ganjiKo: string): LookBack | null {
  const text = (note ?? "").trim();
  if (!date || !text) return null;
  return { daysAgo: daysBetween(date, today), ganjiKo, note: text };
}

