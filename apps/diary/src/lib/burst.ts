/**
 * 저장 팡(SaveBurst, save 모드)을 화면 이동과 따로 띄우는 작은 가게 (2026-12-16 주인: "일기 쓰기 저장하면 나 탭으로 바로 넘어갔다가 카드가 떠").
 *
 * 전에는 저장 → 나 탭이 서버 답(웹: 나 화면 전체 · 토스: getMe)을 받아 다 그린 뒤에 팡이 떴다 — 나 탭이 먼저 보이고 카드가 늦게 왔다.
 * 이제는
 *   ① 쓰기 폼(EntryForm)이 "저장하기"를 누르는 순간 openSaveBurst — 그날 카드 · 행복도 도장은 폼이 이미 안다.
 *   ② 팡은 화면 밖 BurstHost(웹 app/layout.tsx · 토스 App.tsx)가 그린다 — 쓰기에서 나로 넘어가도 그대로 떠 있다.
 *   ③ 나 화면이 서버 답을 받으면 BurstLanding이 landSaveBurst로 늦은 줄("N일 더 쓰면" · 도장판 줄 · 절기 도장)을 채운다.
 *      방금 연 팡이 없으면(나 화면을 새로 열었거나 모듈이 새로 읽혔다) 그때 연다 — 같은 저장은 한 번만(sessionStorage 열쇠).
 *   ④ 저장이 실패하면 폼이 dropSaveBurst로 거둔다. "확인"은 closeSaveBurst — 나 화면은 닫힌 것을 보고 주소 꼬리를 떼고 달력으로 내려간다.
 * React를 가져오지 않는다(서버 화면도 relativeDayWord 같은 것을 쓰려면 이 파일 대신 lib/time.ts를 본다).
 */

import type { RowProgress } from "./stats/ganji";
import type { TermProgress } from "./stats/jeolgi";
import type { DayEvent } from "./stats/events";

export interface BurstBase {
  /** 저장한 날 YYYY-MM-DD */
  date: string;
  ganjiKo: string;
  ganjiHanja: string;
  cardSrc: string;
  happiness: number;
  /** "오늘" · "어제" · "10월 13일" (lib/time.ts relativeDayWord) */
  when: string;
}

/** 서버 답이 와야 아는 것 */
export interface BurstExtra {
  unlockLeft: number;
  recentHappiness: number[];
  /** 명세 69: 저장한 날이 든 도장판 줄의 진척(lib/stats/ganji.ts rowProgressOf). 옛 토스 서버면 null */
  row: RowProgress | null;
  /** 명세 70: 저장한 날이 든 절기의 진척. 2026-12-17 주인 "절기를 없애줘"로 더 넣지 않는다(없음 · null이면 팡에 절기 도장이 없다) */
  term?: TermProgress | null;
  /** 명세 71: 저장한 날이 행사 날(입춘 · 설날)이면 그 행사(lib/stats/events.ts eventOfDate). 아니거나 옛 서버면 null · 없음 */
  event?: DayEvent | null;
}

export interface BurstState {
  /** 열 때마다 새 번호 */
  id: number;
  /** 연 시각(ms) — SaveBurst signature에 같이 넣어 새로 읽힌 페이지의 번호와 겹치지 않게 */
  at: number;
  base: BurstBase;
  /** null = 서버 답을 기다리는 중 (SaveBurst waiting) */
  extra: BurstExtra | null;
  closed: boolean;
  /** 명세 69: 이 저장으로 줄이 다 찼고, 이 기기에서 그 줄 · 그날을 처음 축하한다(같은 날을 고쳐 다시 저장하면 false) */
  celebrateRow: boolean;
  /** 명세 70: 이 저장으로 그 절기의 다섯째 날이 찼고, 이 기기에서 그 절기를 처음 축하한다 */
  celebrateTerm: boolean;
  /** 명세 71: 이 저장이 행사 날 기록이고, 이 기기에서 그 행사 날을 처음 축하한다 */
  celebrateEvent: boolean;
}

/** 폼이 연 팡과 나 화면의 서버 답을 같은 저장으로 보는 시간. 저장 왕복은 대개 몇 초 */
const LAND_WINDOW_MS = 120_000;

let state: BurstState | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function set(next: BurstState | null): void {
  state = next;
  for (const l of listeners) l();
}

export function subscribeBurst(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function burstSnapshot(): BurstState | null {
  return state;
}

const seenKey = (key: string) => `saju-burst:${key}`;
function seen(key: string): boolean {
  try {
    return sessionStorage.getItem(seenKey(key)) !== null;
  } catch {
    return false;
  }
}
function markSeen(key: string): void {
  try {
    sessionStorage.setItem(seenKey(key), "1");
  } catch {
    /* 저장소를 못 써도 팡은 뜬다 */
  }
}

/** 이 기기에서 그 열쇠의 축하가 처음이면 true (localStorage). 저장소를 못 쓰면 늘 true */
function claimOnce(key: string): boolean {
  try {
    if (localStorage.getItem(key) !== null) return false;
    localStorage.setItem(key, "1");
    return true;
  } catch {
    return true;
  }
}
/** 명세 69: 줄이 다 찬 축하는 그 줄 · 그날에 한 번만 */
function celebrates(base: BurstBase, extra: BurstExtra | null): boolean {
  const row = extra?.row;
  return Boolean(row?.justFilled) && claimOnce(`saju-row-done:${row!.row}:${base.date}`);
}
/** 명세 70: 절기 도장 축하는 그 절기에 한 번만(열쇠 = 절기 첫날) */
function celebratesTerm(extra: BurstExtra | null): boolean {
  const term = extra?.term;
  return Boolean(term?.justDone) && claimOnce(`saju-term-done:${term!.from}`);
}

/** 명세 71: 행사 도장 축하는 그 행사 날에 한 번만(열쇠 = 그 날짜) */
function celebratesEvent(base: BurstBase, extra: BurstExtra | null): boolean {
  const ev = extra?.event;
  return Boolean(ev && ev.date === base.date) && claimOnce(`saju-event-done:${base.date}`);
}

/** ① 쓰기 폼: 저장을 누르는 순간. 돌려준 번호로 실패 때 거둔다 */
export function openSaveBurst(base: BurstBase): number {
  const id = ++seq;
  set({ id, at: Date.now(), base, extra: null, closed: false, celebrateRow: false, celebrateTerm: false, celebrateEvent: false });
  return id;
}

/** ④ 저장 실패: 그 팡이 아직 떠 있으면 거둔다 */
export function dropSaveBurst(id: number): void {
  if (state?.id === id) set(null);
}

/** 팡의 "확인" */
export function closeSaveBurst(id: number): void {
  if (state?.id === id && !state.closed) set({ ...state, closed: true });
}

/**
 * ③ 나 화면이 서버 답을 받았다. key = 그 저장 하나의 열쇠(날짜 · 시각 · 내용).
 * 같은 날짜로 방금 연 팡이 있으면 늦은 줄만 채운다(이미 닫혔으면 닫힌 채로 둔다). 없으면 처음 보는 저장일 때만 연다.
 */
export function landSaveBurst(base: BurstBase, extra: BurstExtra, key: string): void {
  const s = state;
  if (s && s.base.date === base.date && Date.now() - s.at < LAND_WINDOW_MS) {
    markSeen(key);
    // 답이 오기 전에 닫았으면 축하를 쓰지 않는다(그 줄 · 그날의 한 번을 남겨 둔다)
    if (!s.extra)
      set({
        ...s,
        extra,
        celebrateRow: !s.closed && celebrates(s.base, extra),
        celebrateTerm: !s.closed && celebratesTerm(extra),
        celebrateEvent: !s.closed && celebratesEvent(s.base, extra),
      });
    return;
  }
  if (seen(key)) return;
  markSeen(key);
  set({ id: ++seq, at: Date.now(), base, extra, closed: false, celebrateRow: celebrates(base, extra), celebrateTerm: celebratesTerm(extra), celebrateEvent: celebratesEvent(base, extra) });
}

/** 시험용: 가게를 비운다 */
export function resetBurstForTest(): void {
  state = null;
  seq = 0;
  listeners.clear();
}
