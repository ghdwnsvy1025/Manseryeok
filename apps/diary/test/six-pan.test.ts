import { describe, expect, it } from "vitest";
import { GANJI_60 } from "@saju/engine";
import { albumRoundOf, albumRoundOfIndexes, fullRows, ganjiGrid, rowProgressOf } from "@/lib/stats/ganji";
import { eventCellsOf, eventOfDate, eventsOfYear } from "@/lib/stats/events";
import { todayCueOf } from "@/lib/stats/cue";
import { termBoardOf } from "@/lib/stats/jeolgi";
import { dayGanji } from "@/lib/ganji";
import { addDays } from "@/lib/time";
import { roundWord } from "@/lib/stats/round-word";

// 6판 (2026-12-17 주인 "추천대로"): 명세 71 행사 도장 · 72 두 바퀴째 · 73 오늘 칸 예고
const row = (index: number, date = "2025-01-01") => ({ entry_date: date, happiness: 6, moods: [], day_ganji_index: index, day_stem: "", day_branch: "" });
const all60 = (except: number[] = []) => GANJI_60.map((_, i) => i).filter((i) => !except.includes(i));

describe("명세 71 행사 날 (lib/stats/events.ts)", () => {
  it("2027: 입춘 2-04 · 설날 2-07(한국 음력 — 중국 음력의 2-06이 아니다)", () => {
    expect(eventOfDate("2027-02-04")).toMatchObject({ key: "ipchun", name: "입춘", yearKo: "정미" });
    expect(eventOfDate("2027-02-07")).toMatchObject({ key: "seollal", name: "설날", yearKo: null });
    expect(eventOfDate("2027-02-06")).toBeNull();
    expect(eventOfDate("2026-12-17")).toBeNull();
  });

  it("2026: 입춘 2-04, 설날 2-17 — 날짜 순", () => {
    expect(eventsOfYear(2026).map((e) => [e.name, e.date])).toEqual([
      ["입춘", "2026-02-04"],
      ["설날", "2026-02-17"],
    ]);
  });

  it("나 탭 행사 칸: 두 달 안에 올 날은 해를 넘어서도 보이고, 지난 빈 날은 없다", () => {
    // 병오년 판(2026-02-04 ~ 2027-02-03), 오늘 12-17: 지난 입춘 · 설날(기록 없음)은 빠지고 다가오는 2027 두 날이 보인다
    const b = termBoardOf(["2026-12-17"], "2026-12-17");
    expect(b.events.map((e) => [e.name, e.date, e.done, e.future])).toEqual([
      ["입춘", "2027-02-04", false, true],
      ["설날", "2027-02-07", false, true],
    ]);
    // 입춘에 쓰면 그 칸이 받은 도장, 설날은 아직
    const c = termBoardOf(["2027-02-04"], "2027-02-04");
    expect(c.events.map((e) => [e.name, e.done])).toEqual([
      ["입춘", true],
      ["설날", false],
    ]);
    // 설날을 지나서 나중에 채운 기록도 친다
    expect(eventCellsOf(["2027-02-07"], "2027-02-04", "2028-02-03", "2027-03-01").map((e) => [e.name, e.done])).toEqual([["설날", true]]);
    // 기록 없이 지나간 날은 보이지 않는다
    expect(eventCellsOf([], "2027-02-04", "2028-02-03", "2027-03-01")).toEqual([]);
  });
});

describe("명세 72 두 바퀴째 (lib/stats/ganji.ts)", () => {
  it("바퀴 = 60칸 가운데 가장 적은 기록 수 + 1", () => {
    expect(albumRoundOfIndexes([])).toEqual({ round: 1, filled: 0 });
    expect(albumRoundOfIndexes([3, 3, 7])).toEqual({ round: 1, filled: 2 });
    expect(albumRoundOfIndexes([...all60(), 3])).toEqual({ round: 2, filled: 1 });
    // 막 다 채운 판은 두 바퀴째 칸이 생기기 전까지 끝난 판(60 / 60)으로 보인다
    expect(albumRoundOfIndexes(all60())).toEqual({ round: 1, filled: 60 });
    expect(albumRoundOfIndexes([...all60(), ...all60()])).toEqual({ round: 2, filled: 60 });
    expect(albumRoundOf(ganjiGrid([...all60(), 3, 3].map((i) => row(i))))).toEqual({ round: 2, filled: 1 });
  });

  it("60번째 칸을 채운 저장은 첫 판이 다 찼다(boardDone)", () => {
    const cells = ganjiGrid(all60().map((i) => row(i)));
    const p = rowProgressOf(cells, 59);
    expect(p).toMatchObject({ round: 1, justFilled: true, boardDone: true, rowsDone: 6 });
    expect(p.filled.every(Boolean)).toBe(true);
  });

  it("두 바퀴째의 첫 도장은 두 바퀴째 줄에 찍힌다", () => {
    const cells = ganjiGrid([...all60(), 3].map((i) => row(i)));
    const p = rowProgressOf(cells, 3);
    expect(p.round).toBe(2);
    expect(p.filled).toEqual([false, false, false, true, false, false, false, false, false, false]);
    expect(p).toMatchObject({ justFilled: false, boardDone: false, rowsDone: 0 });
    expect(fullRows(cells, 2).some(Boolean)).toBe(false);
  });

  it("첫 판에서 같은 카드를 또 만난 날은 첫 판 그대로(이미 찬 칸)", () => {
    const cells = ganjiGrid([0, 1, 2, 3, 3].map((i) => row(i)));
    expect(rowProgressOf(cells, 3)).toMatchObject({ round: 1, justFilled: false, boardDone: false });
    expect(rowProgressOf(cells, 3).filled.slice(0, 4)).toEqual([true, true, true, true]);
  });

  it("바퀴를 부르는 말", () => {
    expect(roundWord(2)).toBe("두 바퀴째");
    expect(roundWord(3)).toBe("세 바퀴째");
    expect(roundWord(11)).toBe("11 바퀴째");
  });
});

describe("명세 73 오늘 칸 예고 (lib/stats/cue.ts)", () => {
  const today = "2026-12-17";
  const ti = dayGanji(today).index;
  const at = (date: string) => ({ entry_date: date, day_ganji_index: dayGanji(date).index });
  const idx = (i: number, date = "2020-01-01") => ({ entry_date: date, day_ganji_index: i });

  it("오늘 이미 썼으면 없다", () => {
    expect(todayCueOf({ today, todayIndex: ti, entries: [at(today)] })).toBeNull();
  });

  it("처음 만나는 카드면 '새 카드'", () => {
    expect(todayCueOf({ today, todayIndex: ti, entries: [] })).toEqual({ kind: "new", text: "새 카드" });
  });

  it("행사 날이 먼저", () => {
    const d = "2027-02-04";
    expect(todayCueOf({ today: d, todayIndex: dayGanji(d).index, entries: [] })).toEqual({ kind: "event", text: "입춘 도장" });
    const s = "2027-02-07";
    expect(todayCueOf({ today: s, todayIndex: dayGanji(s).index, entries: [] })).toEqual({ kind: "event", text: "설날 도장" });
  });

  it("줄의 아홉 칸이 찼으면 '줄 마지막 칸'", () => {
    const rowStart = ti - (ti % 10);
    const entries = Array.from({ length: 10 }, (_, c) => rowStart + c).filter((i) => i !== ti).map((i) => idx(i));
    expect(todayCueOf({ today, todayIndex: ti, entries })).toEqual({ kind: "row_last", text: "줄 마지막 칸" });
  });

  it("59칸이 찼으면 '판 마지막 칸'", () => {
    expect(todayCueOf({ today, todayIndex: ti, entries: all60([ti]).map((i) => idx(i)) })).toEqual({ kind: "board_last", text: "판 마지막 칸" });
  });

  it("절기 다섯째 날 예고는 없다(2026-12-17 절기 도장을 뺐다) — 이 절기에 네 날을 써도 '새 카드'", () => {
    const entries = ["2026-12-07", "2026-12-08", "2026-12-10", "2026-12-12"].map(at);
    expect(todayCueOf({ today, todayIndex: ti, entries })).toEqual({ kind: "new", text: "새 카드" });
  });

  it("이미 만난 카드면 'N 번째 도장'", () => {
    expect(todayCueOf({ today, todayIndex: ti, entries: [at(addDays(today, -60))] })).toEqual({ kind: "nth", text: "두 번째 도장" });
  });

  it("60칸을 다 모은 뒤에는 '두 바퀴째 새 칸'", () => {
    expect(todayCueOf({ today, todayIndex: ti, entries: all60().map((i) => idx(i)) })).toEqual({ kind: "new", text: "두 바퀴째 새 칸" });
  });
});
