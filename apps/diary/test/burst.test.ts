import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { burstSnapshot, closeSaveBurst, dropSaveBurst, landSaveBurst, openSaveBurst, resetBurstForTest, subscribeBurst, type BurstBase, type BurstExtra } from "@/lib/burst";
import { relativeDayWord } from "@/lib/time";

// 명세 68: 저장 팡을 저장 버튼을 누르는 순간 띄우고, 나 화면이 서버 답으로 늦은 줄을 채운다
const base: BurstBase = { date: "2026-12-16", ganjiKo: "갑진", ganjiHanja: "甲辰", cardSrc: "/cards-square/갑진.webp?v=2", happiness: 7, when: "오늘" };
const extra: BurstExtra = { unlockLeft: 3, recentHappiness: [5, 6], row: null, term: null };
// 명세 69: 이 저장으로 줄(열흘)이 다 찼다
const rowDone: BurstExtra = { ...extra, row: { row: 4, filled: Array(10).fill(true), col: 0, justFilled: true, rowsDone: 1, from: "2026-12-16", to: "2026-12-25" } };
// 명세 70: 이 저장으로 절기(대설)의 다섯째 날이 찼다
const termDone: BurstExtra = { ...extra, term: { name: "대설", from: "2026-12-07", to: "2026-12-21", count: 5, need: 5, done: true, justDone: true } };

const store = new Map<string, string>();
const local = new Map<string, string>();
beforeEach(() => {
  resetBurstForTest();
  store.clear();
  local.clear();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => local.get(k) ?? null,
    setItem: (k: string, v: string) => void local.set(k, v),
  };
});
afterEach(() => {
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe("저장 팡 가게 (lib/burst.ts)", () => {
  it("저장을 누르면 바로 열리고, 서버 답을 기다린다", () => {
    let calls = 0;
    subscribeBurst(() => calls++);
    openSaveBurst(base);
    const s = burstSnapshot();
    expect(s?.base).toEqual(base);
    expect(s?.extra).toBeNull();
    expect(s?.closed).toBe(false);
    expect(calls).toBe(1);
  });

  it("나 화면이 같은 날의 답을 주면 늦은 줄만 채운다 — 새로 열지 않는다", () => {
    const id = openSaveBurst(base);
    landSaveBurst({ ...base, when: "다른 말" }, extra, "2026-12-16|1|k");
    const s = burstSnapshot();
    expect(s?.id).toBe(id);
    expect(s?.extra).toEqual(extra);
    expect(s?.base.when).toBe("오늘");
  });

  it("저장이 실패하면 거둔다 · 다른 번호는 건드리지 않는다", () => {
    const id = openSaveBurst(base);
    dropSaveBurst(id + 1);
    expect(burstSnapshot()).not.toBeNull();
    dropSaveBurst(id);
    expect(burstSnapshot()).toBeNull();
  });

  it("답이 오기 전에 닫았으면 닫힌 채로 채운다", () => {
    const id = openSaveBurst(base);
    closeSaveBurst(id);
    landSaveBurst(base, extra, "2026-12-16|1|k");
    expect(burstSnapshot()?.closed).toBe(true);
    expect(burstSnapshot()?.extra).toEqual(extra); // 채워 두되 다시 열지 않는다
  });

  it("방금 연 팡이 없으면(새로고침 · 바로 들어옴) 나 화면이 연다 — 같은 저장은 한 번만", () => {
    landSaveBurst(base, extra, "2026-12-16|9|k");
    const first = burstSnapshot();
    expect(first?.extra).toEqual(extra);
    closeSaveBurst(first!.id);
    resetBurstForTest(); // 페이지를 새로 읽은 것과 같다(모듈 상태가 비고 sessionStorage는 남는다)
    landSaveBurst(base, extra, "2026-12-16|9|k");
    expect(burstSnapshot()).toBeNull();
  });

  it("다른 날짜의 답은 지금 팡을 채우지 않고 새로 연다", () => {
    const id = openSaveBurst(base);
    landSaveBurst({ ...base, date: "2026-12-15", when: "어제" }, extra, "2026-12-15|1|k");
    expect(burstSnapshot()?.id).not.toBe(id);
    expect(burstSnapshot()?.base.date).toBe("2026-12-15");
  });

  it("명세 69: 줄이 다 찬 저장은 축하를 켠다 — 같은 날을 고쳐 다시 저장하면 다시 켜지 않는다", () => {
    openSaveBurst(base);
    landSaveBurst(base, rowDone, "2026-12-16|1|k");
    expect(burstSnapshot()?.celebrateRow).toBe(true);
    closeSaveBurst(burstSnapshot()!.id);
    openSaveBurst(base);
    landSaveBurst(base, rowDone, "2026-12-16|2|k2");
    expect(burstSnapshot()?.celebrateRow).toBe(false);
  });

  it("명세 69: 줄이 덜 찼거나 답이 오기 전에 닫았으면 축하하지 않는다(닫은 경우 한 번을 남긴다)", () => {
    openSaveBurst(base);
    landSaveBurst(base, { ...rowDone, row: { ...rowDone.row!, justFilled: false } }, "2026-12-16|1|k");
    expect(burstSnapshot()?.celebrateRow).toBe(false);
    const id = openSaveBurst(base);
    closeSaveBurst(id);
    landSaveBurst(base, rowDone, "2026-12-16|2|k");
    expect(burstSnapshot()?.celebrateRow).toBe(false);
    openSaveBurst(base);
    landSaveBurst(base, rowDone, "2026-12-16|3|k");
    expect(burstSnapshot()?.celebrateRow).toBe(true);
  });

  it("명세 70: 절기 다섯째 날을 채운 저장은 도장 축하를 켠다 — 그 절기에 한 번만", () => {
    openSaveBurst(base);
    landSaveBurst(base, termDone, "2026-12-16|1|k");
    expect(burstSnapshot()).toMatchObject({ celebrateTerm: true, celebrateRow: false });
    expect(local.get("saju-term-done:2026-12-07")).toBe("1");
    // 같은 절기의 다른 날을 고쳐 다시 저장해도(다섯 날 그대로) 다시 켜지 않는다
    openSaveBurst({ ...base, date: "2026-12-15" });
    landSaveBurst({ ...base, date: "2026-12-15" }, termDone, "2026-12-15|2|k");
    expect(burstSnapshot()?.celebrateTerm).toBe(false);
  });

  it("명세 70: 다섯 날이 안 됐거나 이미 넘었으면, 답 전에 닫았으면 축하하지 않는다(닫은 경우 한 번을 남긴다)", () => {
    openSaveBurst(base);
    landSaveBurst(base, { ...termDone, term: { ...termDone.term!, count: 4, done: false, justDone: false } }, "2026-12-16|1|k");
    expect(burstSnapshot()?.celebrateTerm).toBe(false);
    openSaveBurst(base);
    landSaveBurst(base, { ...termDone, term: { ...termDone.term!, count: 6, justDone: false } }, "2026-12-16|2|k");
    expect(burstSnapshot()?.celebrateTerm).toBe(false);
    const id = openSaveBurst(base);
    closeSaveBurst(id);
    landSaveBurst(base, termDone, "2026-12-16|3|k");
    expect(burstSnapshot()?.celebrateTerm).toBe(false);
    expect(local.has("saju-term-done:2026-12-07")).toBe(false);
  });

  it("명세 71: 행사 날(입춘 · 설날) 기록은 도장 축하를 켠다 — 그 날에 한 번만", () => {
    const day = { ...base, date: "2027-02-04" };
    const ipchun: BurstExtra = { ...extra, event: { key: "ipchun", name: "입춘", date: "2027-02-04", yearKo: "정미" } };
    openSaveBurst(day);
    landSaveBurst(day, ipchun, "2027-02-04|1|k");
    expect(burstSnapshot()?.celebrateEvent).toBe(true);
    expect(local.get("saju-event-done:2027-02-04")).toBe("1");
    openSaveBurst(day);
    landSaveBurst(day, ipchun, "2027-02-04|2|k");
    expect(burstSnapshot()?.celebrateEvent).toBe(false);
    // 행사가 다른 날 것이면(엉뚱한 답) 켜지 않는다
    openSaveBurst(base);
    landSaveBurst(base, ipchun, "2026-12-16|3|k");
    expect(burstSnapshot()?.celebrateEvent).toBe(false);
  });

  it("그날을 부르는 말", () => {
    expect(relativeDayWord("2026-12-16", "2026-12-16")).toBe("오늘");
    expect(relativeDayWord("2026-12-15", "2026-12-16")).toBe("어제");
    expect(relativeDayWord("2026-12-01", "2026-12-16")).toBe("12월 1일");
    expect(relativeDayWord("2025-12-31", "2026-01-01")).toBe("어제");
  });
});
