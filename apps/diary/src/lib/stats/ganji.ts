// 간지별 내 행복도. 기록을 60갑자 · 천간 · 지지 · 오행으로 묶어 평균을 낸다.
// 저장하지 않고 읽을 때 계산한다. 기록 수천 건이어도 즉시 끝난다.
import { BRANCHES, BRANCHES_KO, ELEMENT_EN_TO_KO, ELEMENT_WORD as ENGINE_ELEMENT_WORD, GANJI_60, STEMS, STEMS_KO, STEM_META, BRANCH_META } from "@saju/engine";
import type { EntryLike } from "../fortune/personal";
import { AREAS, type AreaKey, type Areas } from "../entry";
import { addDays } from "../time";

/** 영역 점수까지 있는 기록 (2026-10-31) */
type AreaEntry = EntryLike & { areas?: Areas | null };

export type Signal = "없음" | "약함" | "보통" | "뚜렷함";

/** 기록 수 → 믿을 만한 정도. 숫자를 숨기지 않고 옆에 같이 보여 준다 */
export function signalOf(n: number): Signal {
  if (n <= 0) return "없음";
  if (n < 3) return "약함";
  if (n < 7) return "보통";
  return "뚜렷함";
}

export interface Bucket {
  key: string; // 한자 또는 오행 한글
  ko: string; // 읽는 이름
  n: number;
  mean: number | null;
  signal: Signal;
  /** 오늘의 작은 약속을 지킨 날 수 (톤 v3.2). 1 이상이면 격자 칸이 금테 */
  keptCount: number;
}

export interface GanjiCell extends Bucket {
  index: number; // 0~59
  hanja: string; // 甲子
}

const ELEMENT_KO: Record<string, string> = ELEMENT_EN_TO_KO;
const ELEMENT_WORD: Record<string, string> = ENGINE_ELEMENT_WORD;

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

/** valueOf: 무엇의 평균인지 (기본 하루 행복도). null이면 그 기록은 건너뛴다 — 영역 점수가 없는 날 (2026-10-31) */
function bucketize<K extends string, E extends EntryLike = EntryLike>(
  entries: E[],
  keyOf: (e: E) => K,
  keys: readonly K[],
  koOf: (k: K) => string,
  valueOf: (e: E) => number | null = (e) => e.happiness,
): Bucket[] {
  const acc = new Map<K, number[]>();
  const kept = new Map<K, number>();
  for (const e of entries) {
    const v = valueOf(e);
    if (v === null) continue;
    const k = keyOf(e);
    const arr = acc.get(k) ?? [];
    arr.push(v);
    acc.set(k, arr);
    if (e.promise === "kept") kept.set(k, (kept.get(k) ?? 0) + 1);
  }
  return keys.map((k) => {
    const xs = acc.get(k) ?? [];
    const mean = xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
    return { key: k, ko: koOf(k), n: xs.length, mean, signal: signalOf(xs.length), keptCount: kept.get(k) ?? 0 };
  });
}

/** 60칸. 화면 격자 순서는 index 순 (甲子 → 癸亥) */
export function ganjiGrid(entries: EntryLike[]): GanjiCell[] {
  const buckets = bucketize(
    entries,
    (e) => String(e.day_ganji_index),
    GANJI_60.map((_, i) => String(i)),
    (k) => STEMS_KO[Number(k) % 10]! + BRANCHES_KO[Number(k) % 12]!,
  );
  return buckets.map((b) => ({ ...b, index: Number(b.key), hanja: GANJI_60[Number(b.key)]! }));
}

/**
 * 명세 69 (2026-12-16 주인 "줄 채우기 먼저"): 도장판 줄 채우기.
 * 격자는 간지 순번대로 한 줄에 10칸(甲 → 癸)이라 가로 한 줄 = 이어진 열흘이다. 6줄 × 10칸.
 * 칸을 모은 것 = 그 간지 날의 기록이 하나라도 있다(지난 날을 채운 것도 같다 — "모은 카드"와 같은 규칙, 주인 추천안).
 */
export const ROW_SIZE = 10;
export const ROW_COUNT = GANJI_60.length / ROW_SIZE;

export interface RowProgress {
  /** 줄 번호 0~5 (위에서부터) */
  row: number;
  /** 그 줄 열 칸을 모았는지 — 왼쪽(甲)부터 */
  filled: boolean[];
  /** 저장한 날의 칸 0~9 */
  col: number;
  /** 이번 저장으로 그 줄의 마지막 칸이 찼다: 줄이 다 찼고, 저장한 날의 간지 기록이 그 하루뿐이다 */
  justFilled: boolean;
  /** 다 찬 줄 수 0~6 */
  rowsDone: number;
  /** 저장한 날이 든 이번 열흘의 첫날 · 끝날 YYYY-MM-DD (甲일 ~ 癸일). 날짜를 모르면 null — 2026-12-16 주인 "한줄은 어떻게 채우는 거야??" */
  from: string | null;
  to: string | null;
}

/** 줄마다 다 찼는지 (6개, 위에서부터) */
export function fullRows(cells: GanjiCell[]): boolean[] {
  const byIndex = new Map(cells.map((c) => [c.index, c.n > 0]));
  return Array.from({ length: ROW_COUNT }, (_, r) =>
    Array.from({ length: ROW_SIZE }, (_, c) => byIndex.get(r * ROW_SIZE + c) === true).every(Boolean),
  );
}

/** 저장한 날(간지 순번 index, 날짜 date)이 든 줄의 진척. cells는 저장한 기록까지 들어간 격자 */
export function rowProgressOf(cells: GanjiCell[], index: number, date?: string): RowProgress {
  const i = ((Math.trunc(index) % GANJI_60.length) + GANJI_60.length) % GANJI_60.length;
  const row = Math.floor(i / ROW_SIZE);
  const col = i % ROW_SIZE;
  const count = new Map(cells.map((c) => [c.index, c.n]));
  const filled = Array.from({ length: ROW_SIZE }, (_, c) => (count.get(row * ROW_SIZE + c) ?? 0) > 0);
  const full = filled.every(Boolean);
  return {
    row,
    filled,
    col,
    justFilled: full && (count.get(i) ?? 0) === 1,
    rowsDone: fullRows(cells).filter(Boolean).length,
    from: date ? addDays(date, -col) : null,
    to: date ? addDays(date, ROW_SIZE - 1 - col) : null,
  };
}

export function byStem(entries: EntryLike[]): Bucket[] {
  return bucketize(entries, (e) => e.day_stem, STEMS_KO, (k) => k);
}

export function byBranch(entries: EntryLike[]): Bucket[] {
  return bucketize(entries, (e) => e.day_branch, BRANCHES_KO, (k) => k);
}

/** 그날 천간의 오행 (목화토금수) */
export function stemElementKo(stemKo: string): string {
  const i = STEMS_KO.indexOf(stemKo as (typeof STEMS_KO)[number]);
  return i < 0 ? "?" : ELEMENT_KO[STEM_META[STEMS[i]!]!.element]!;
}

export function branchElementKo(branchKo: string): string {
  const i = BRANCHES_KO.indexOf(branchKo as (typeof BRANCHES_KO)[number]);
  return i < 0 ? "?" : ELEMENT_KO[BRANCH_META[BRANCHES[i]!]!.element]!;
}

export function byElement(entries: EntryLike[]): Bucket[] {
  return bucketize(entries, (e) => stemElementKo(e.day_stem), ["목", "화", "토", "금", "수"], (k) => `${ELEMENT_WORD[k]}(${k})`);
}

export interface Highlights {
  total: number;
  overallMean: number | null;
  /** n ≥ 2 인 60갑자 중 평균 최고/최저 */
  bestGanji: GanjiCell | null;
  worstGanji: GanjiCell | null;
  /** n ≥ 3 인 천간·지지 중 최고 */
  bestStem: Bucket | null;
  bestBranch: Bucket | null;
  /** 아직 한 번도 안 겪은 간지 수 */
  unseen: number;
  /** 가장 최근 기록 (entry_date가 있으면 그 최대값, 없으면 입력 순서의 첫 항목 — listEntriesForStats는 날짜 역순). 기록 0이면 null */
  latest: EntryLike | null;
}

function top(buckets: Bucket[], minN: number, dir: 1 | -1): Bucket | null {
  const ok = buckets.filter((b) => b.n >= minN && b.mean !== null);
  if (ok.length === 0) return null;
  return ok.reduce((best, b) => (dir * (b.mean! - best.mean!) > 0 ? b : best));
}

function latestOf(entries: EntryLike[]): EntryLike | null {
  let best: EntryLike | null = null;
  for (const e of entries) {
    if (!best) best = e;
    else if (e.entry_date && best.entry_date && e.entry_date > best.entry_date) best = e;
  }
  return best;
}

export function highlights(entries: EntryLike[]): Highlights {
  const grid = ganjiGrid(entries);
  const total = entries.length;
  const overallMean = total ? round1(entries.reduce((a, e) => a + e.happiness, 0) / total) : null;
  return {
    total,
    overallMean,
    latest: latestOf(entries),
    bestGanji: top(grid, 2, 1) as GanjiCell | null,
    worstGanji: top(grid, 2, -1) as GanjiCell | null,
    bestStem: top(byStem(entries), 3, 1),
    bestBranch: top(byBranch(entries), 3, 1),
    unseen: grid.filter((c) => c.n === 0).length,
  };
}

export interface AreaGlyphs {
  key: AreaKey;
  label: string;
  /** 이 영역을 매긴 기록 수 */
  n: number;
  stems: Bucket[];
  branches: Bucket[];
  elements: Bucket[];
}

/**
 * 영역별 "글자별 행복도" (2026-10-31 사용자 Q4 = b): 그 영역 점수(5단계 × 2 = 10점 기준)를 천간·지지·오행으로 묶는다.
 * "금 기운 날에 돈 점수가 높았어요" 같은 통계. 영역 점수는 2026-10-31부터 저장돼 이전 기록은 빠진다.
 */
export function areaGlyphs(entries: AreaEntry[]): AreaGlyphs[] {
  return AREAS.map((a) => {
    const valueOf = (e: AreaEntry) => {
      const lv = e.areas?.[a.key];
      return typeof lv === "number" ? lv * 2 : null;
    };
    return {
      key: a.key,
      label: a.label,
      n: entries.filter((e) => valueOf(e) !== null).length,
      stems: bucketize(entries, (e) => e.day_stem, STEMS_KO, (k) => k, valueOf),
      branches: bucketize(entries, (e) => e.day_branch, BRANCHES_KO, (k) => k, valueOf),
      elements: bucketize(entries, (e) => stemElementKo(e.day_stem), ["목", "화", "토", "금", "수"], (k) => `${ELEMENT_WORD[k]}(${k})`, valueOf),
    };
  });
}
