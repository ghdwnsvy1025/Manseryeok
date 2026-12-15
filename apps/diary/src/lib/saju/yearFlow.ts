// 명세 67 (2026-12-15 주인 "다음 후보 2번을 해줘"): 나 탭의 "올해 흐름" 낱장 계산. 서비스 분석 5절 2번.
//
// 2판 (2026-12-16 주인: "글보다 그림이나 도표, 기호 이런 걸로 쓰는 게 좋을 것 같아. 좋은 것, 불리한 것을 써도 되고.
//      그리고 월운도 있으면 좋을 것 같아." → 화면 안 "2안 열두 달 얼굴 달력"을 고름)
//   해: 올해의 이름 한 줄(쉬운 말) + 좋은 것 / 조심할 것 영역 기호(돈 · 일 · 사람 · 배움 · 몸)
//   달: 그 해 절기 달 12개(입춘 달 ~ 소한 달) — 달마다 월운 간지의 60갑자 얼굴, 좋음 · 보통 · 조심, 그 달의 좋은 것 / 조심할 것 영역
//   1판의 문장(body · ground)과 "좋을 달 셋"은 뺐다.
//
// 높낮이 원칙의 예외 (주인 2026-12-16): 토스판 명세 60(2026-12-07)은 나 탭에서 조심할 날 · 맞춤도 % · ○△✕를 뺐고,
// 2026-12-05 "높낮이 그림은 슬프다"도 있었다. 이 낱장에서만 주인이 "불리한 것을 써도 된다"고 했다 — 다른 화면의 명세 60은 그대로.
// 점수 숫자는 여전히 내보내지 않는다(좋음 · 보통 · 조심 세 칸과 영역 이름만).
//
// 계산: 오늘 운세 · 만세력과 같은 코어 판정(@saju/core-rules). 모델 호출 없음.
//   세운 · 월운 = luck(원국, 간지, 세력, 용신) — 오늘 운세의 "올해 · 이달"과 같은 함수.
//   영역 = 코어 luckAreas와 같은 갈래 → 영역 표(LUCK_AREA)에서 연애 · 가족을 뺀 다섯. 천간 · 지지 점수를 영역마다 더해 + 면 좋은 것, − 면 조심할 것.
//   용신을 못 정하면(시간 모름 다수결 실패) 영역 · 달 판정 없이 얼굴만(level null).
//
// 어느 해를 보여 주나: 12월에는 다음 해, 그 밖에는 그 해(양력). 사주 해는 입춘에 바뀌지만 사람들이 부르는 "올해"와 맞춘다.
import { getTenGod, type StemHanja } from "@saju/engine";
import { DEFAULT_POWER_METHOD, balance, luck, monthGanjiList, toCorePillars, toKo, yearGanji, type Group, type Luck } from "@saju/core-rules";
import { characterOfGanji } from "../character";
import { resolveYongsin } from "../fortune/core";
import type { PillarsSnapshot } from "../profile";

/** 십신 → 갈래 (코어 Group과 같은 이름) */
const GROUP_OF: Record<string, Group> = {
  비견: "비겁", 겁재: "비겁", 식신: "식상", 상관: "식상", 편재: "재성", 정재: "재성", 편관: "관성", 정관: "관성", 편인: "인성", 정인: "인성",
};
/** 지지의 정기(본기) 천간 */
const MAIN_STEM: Record<string, string> = {
  子: "癸", 丑: "己", 寅: "甲", 卯: "乙", 辰: "戊", 巳: "丙", 午: "丁", 未: "己", 申: "庚", 酉: "辛", 戌: "戊", 亥: "壬",
};
/** 절기 달의 이름 — 그 달을 여는 절기 (寅월 = 입춘 …) */
const TERM_OF_BRANCH: Record<string, string> = {
  寅: "입춘", 卯: "경칩", 辰: "청명", 巳: "입하", 午: "망종", 未: "소서", 申: "입추", 酉: "백로", 戌: "한로", 亥: "입동", 子: "대설", 丑: "소한",
};
/** 해의 색 (천간 오행) · 띠 (지지) — "붉은 양의 해" */
const COLOR_OF_STEM: Record<string, string> = { 甲: "푸른", 乙: "푸른", 丙: "붉은", 丁: "붉은", 戊: "누런", 己: "누런", 庚: "흰", 辛: "흰", 壬: "검은", 癸: "검은" };
const ANIMAL_OF_BRANCH: Record<string, string> = {
  子: "쥐", 丑: "소", 寅: "호랑이", 卯: "토끼", 辰: "용", 巳: "뱀", 午: "말", 未: "양", 申: "원숭이", 酉: "닭", 戌: "개", 亥: "돼지",
};

/** 영역 다섯 — 오늘 운세의 영역 낱말(fortune/core.ts AREA_WORD)과 같은 말. 이 순서로 보인다 */
export const FLOW_AREAS = ["돈", "일", "사람", "배움", "몸"] as const;
export type FlowArea = (typeof FLOW_AREAS)[number];
/** 갈래 → 영역 (코어 areas.ts LUCK_AREA에서 연애 · 가족을 뺀 것: 대인 → 사람, 재물 → 돈, 직업 → 일, 학업 → 배움, 건강 → 몸) */
const AREA_OF_GROUP: Record<Group, FlowArea[]> = { 비겁: ["사람", "돈"], 식상: ["일", "배움"], 재성: ["돈", "사람"], 관성: ["일"], 인성: ["배움", "몸"] };

/** 올해의 이름 — 그 해 천간이 내 일간에게 무슨 십신인지로 (2026-12-16 주인 "쉬운 말로" 판) */
export const YEAR_NAME: Record<string, string> = {
  비견: "내 일에 집중하는 해",
  겁재: "사람들과 함께 움직이는 해",
  식신: "하고 싶은 일을 해 보는 해",
  상관: "생각을 말로 꺼내는 해",
  편재: "일을 넓혀 보는 해",
  정재: "꾸준히 모으는 해",
  편관: "책임이 커지는 해",
  정관: "맡은 역할을 챙기는 해",
  편인: "혼자 생각이 많아지는 해",
  정인: "배우고 쉬는 해",
};

export type FlowLevel = "good" | "normal" | "caution";

export interface YearFlowMonth {
  /** 절입일 YYYY-MM-DD */
  start: string;
  /** 다음 절입 전날 YYYY-MM-DD */
  end: string;
  /** 칸 이름 "2월" — 절입일이 든 달(대설 달 = "12월", 소한 달 = "1월") */
  label: string;
  /** "4월 5일 ~ 5월 4일". 해를 넘기면 "12월 7일 ~ 이듬해 1월 5일", 소한 달은 "이듬해 1월 6일 ~ 2월 3일" */
  range: string;
  /** 그 달을 여는 절기 "청명" */
  term: string;
  /** 월운 간지 "甲辰" · "갑진" */
  ganji: string;
  ganjiKo: string;
  /** 월운 간지의 60갑자 얼굴 그림 */
  faceSrc: string;
  /** 좋음 · 보통 · 조심. 용신을 못 정했으면 null */
  level: FlowLevel | null;
  /** 그 달 좋은 것 / 조심할 것 영역 (FLOW_AREAS 순서) */
  good: FlowArea[];
  caution: FlowArea[];
}

export interface YearFlow {
  /** 양력 해 2027 */
  year: number;
  /** 세운 간지 "丁未" · "정미" */
  ganji: string;
  ganjiKo: string;
  /** "붉은 양의 해" */
  nickname: string;
  /** 천간 · 지지(정기) 십신 */
  stemGod: string;
  branchGod: string;
  /** 올해의 이름 "꾸준히 모으는 해" */
  name: string;
  /** 올해 좋은 것 / 조심할 것 영역 (FLOW_AREAS 순서). 용신을 못 정했으면 둘 다 빈 목록 */
  good: FlowArea[];
  caution: FlowArea[];
  /** 절기 달 12개, 날짜 순 (입춘 달 ~ 소한 달) */
  months: YearFlowMonth[];
  /** 오늘이 든 달의 칸 번호(0~11). 오늘이 그 해 밖이면(12월에 다음 해를 볼 때) null */
  now: number | null;
}

/** 화면이 보여 줄 해: 12월은 다음 해, 그 밖에는 그 해 */
export function yearFlowYearOf(today: string): number {
  const y = Number(today.slice(0, 4));
  return today.slice(5, 7) === "12" ? y + 1 : y;
}

const md = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`;
function dayBefore(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** 운 하나(세운 · 월운) → 영역별 좋은 것 / 조심할 것. 천간 · 지지 점수를 영역마다 더한다 */
export function areasOfLuck(l: Luck): { good: FlowArea[]; caution: FlowArea[] } {
  const sum = new Map<FlowArea, number>();
  for (const part of [l.천간, l.지지]) {
    for (const a of AREA_OF_GROUP[part.그룹]) sum.set(a, (sum.get(a) ?? 0) + part.점수);
  }
  return {
    good: FLOW_AREAS.filter((a) => (sum.get(a) ?? 0) > 0),
    caution: FLOW_AREAS.filter((a) => (sum.get(a) ?? 0) < 0),
  };
}

/**
 * 달 판정 → 세 칸. 코어 판정은 합계 0에서만 "보통"이라(300명 × 12달 중 0.1%) 그대로 쓰면 달력이 좋음 · 조심 반반이 된다.
 * 300명 × 2027년 12달 실측: 매우 유리 25% · 유리 26% · 주의 32% · 어려움 16%.
 * → 좋음 = 유리 이상(약 51%), 보통 = 보통 · 주의(약 33%, 약한 마이너스), 조심 = 어려움(합계 −3 이하, 약 16%, 한 사람에 보통 2~3달).
 * 주인 "불리한 것을 써도 된다" + 2026-12-05 "높낮이는 슬프다" 사이의 절충 — 뚜렷하게 나쁜 달만 조심으로 표시한다.
 */
const levelOf = (l: Luck): FlowLevel => (l.판정 === "유리" || l.판정 === "매우 유리" ? "good" : l.판정 === "어려움" ? "caution" : "normal");

/** 원국 → 그 해의 흐름 한 장. 원국이 없거나 계산이 실패하면 null(화면에서 낱장을 그리지 않는다) */
export function yearFlowOf(pillars: PillarsSnapshot | null | undefined, today: string): YearFlow | null {
  if (!pillars?.day) return null;
  try {
    const year = yearFlowYearOf(today);
    const ganji = yearGanji(year);
    const dayStem = pillars.day.stem as StemHanja;
    const stemGod = getTenGod(dayStem, ganji[0] as StemHanja);
    const branchGod = getTenGod(dayStem, MAIN_STEM[ganji[1]!] as StemHanja);
    const name = YEAR_NAME[stemGod];
    if (!name || !GROUP_OF[branchGod]) return null;

    // 오늘 운세와 같은 용신(시간 모름이면 12시주 다수결)
    const p = toCorePillars(pillars);
    const b = balance(p, DEFAULT_POWER_METHOD);
    const { y } = resolveYongsin(p, b);
    const yearAreas = y ? areasOfLuck(luck(p, ganji, b, y)) : { good: [], caution: [] };

    const nextYear = (iso: string) => Number(iso.slice(0, 4)) > year;
    const months: YearFlowMonth[] = monthGanjiList(`${year}-02-15`, 12)
      .filter((m) => m.사주연도 === year)
      .map((m) => {
        const start = m.시작.slice(0, 10);
        const end = dayBefore(m.끝.slice(0, 10));
        const l = y ? luck(p, m.간지, b, y) : null;
        const ko = toKo(m.간지);
        return {
          start,
          end,
          label: `${Number(start.slice(5, 7))}월`,
          range: `${nextYear(start) ? "이듬해 " : ""}${md(start)} ~ ${nextYear(end) && !nextYear(start) ? "이듬해 " : ""}${md(end)}`,
          term: TERM_OF_BRANCH[m.간지[1]!]!,
          ganji: m.간지,
          ganjiKo: ko,
          faceSrc: characterOfGanji(ko).faceSrc,
          level: l ? levelOf(l) : null,
          ...(l ? areasOfLuck(l) : { good: [], caution: [] }),
        };
      });

    return {
      year,
      ganji,
      ganjiKo: toKo(ganji),
      nickname: `${COLOR_OF_STEM[ganji[0]!]} ${ANIMAL_OF_BRANCH[ganji[1]!]}의 해`,
      stemGod,
      branchGod,
      name,
      good: yearAreas.good,
      caution: yearAreas.caution,
      months,
      now: ((i) => (i < 0 ? null : i))(months.findIndex((m) => m.start <= today && today <= m.end)),
    };
  } catch (e) {
    console.warn("[year flow] 계산 실패", e);
    return null;
  }
}
