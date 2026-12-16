import { describe, expect, it } from "vitest";
import { GANJI_60 } from "@saju/engine";
import { fullRows, ganjiGrid, rowProgressOf, ROW_COUNT, ROW_SIZE } from "@/lib/stats/ganji";
import { dayRangeWord } from "@/lib/time";

// 명세 69: 도장판 줄 채우기 — 격자 한 줄 = 간지 순번 10개 = 이어진 열흘
const entry = (index: number, date = `2026-01-${String((index % 28) + 1).padStart(2, "0")}`) => ({
  entry_date: date,
  happiness: 6,
  moods: [],
  day_ganji_index: index,
  day_stem: "",
  day_branch: "",
});

describe("도장판 줄 (lib/stats/ganji.ts)", () => {
  it("6줄 × 10칸", () => {
    expect(ROW_SIZE * ROW_COUNT).toBe(GANJI_60.length);
    expect(ROW_COUNT).toBe(6);
  });

  it("저장한 날이 든 줄과 칸, 모은 칸", () => {
    const cells = ganjiGrid([entry(20), entry(21), entry(23)]);
    const p = rowProgressOf(cells, 23);
    expect(p.row).toBe(2);
    expect(p.col).toBe(3);
    expect(p.filled).toEqual([true, true, false, true, false, false, false, false, false, false]);
    expect(p.justFilled).toBe(false);
    expect(p.rowsDone).toBe(0);
    expect(p.from).toBeNull();
  });

  it("마지막 한 칸을 채운 저장이면 justFilled", () => {
    const rows = Array.from({ length: 10 }, (_, c) => entry(50 + c));
    const p = rowProgressOf(ganjiGrid(rows), 57);
    expect(p.row).toBe(5);
    expect(p.filled.every(Boolean)).toBe(true);
    expect(p.justFilled).toBe(true);
    expect(p.rowsDone).toBe(1);
    expect(fullRows(ganjiGrid(rows))).toEqual([false, false, false, false, false, true]);
  });

  it("이미 다 찬 줄에 같은 간지를 또 쓰면(60일 뒤) justFilled가 아니다", () => {
    const rows = [...Array.from({ length: 10 }, (_, c) => entry(c)), entry(4, "2026-03-05")];
    const p = rowProgressOf(ganjiGrid(rows), 4);
    expect(p.filled.every(Boolean)).toBe(true);
    expect(p.justFilled).toBe(false);
  });

  it("날짜를 주면 그 열흘의 첫날(甲) · 끝날(癸)", () => {
    // 2026-12-16 = 갑자일(순번 0) → 첫 줄 12/16 ~ 12/25
    const p = rowProgressOf(ganjiGrid([]), 0, "2026-12-16");
    expect([p.from, p.to]).toEqual(["2026-12-16", "2026-12-25"]);
    // 12/30 = 무인일(순번 14) → 둘째 줄 12/26 ~ 1/4
    const q = rowProgressOf(ganjiGrid([]), 14, "2026-12-30");
    expect([q.from, q.to]).toEqual(["2026-12-26", "2027-01-04"]);
    expect(rowProgressOf(ganjiGrid([]), 3).from).toBeNull();
  });

  it("열흘 날짜 말", () => {
    expect(dayRangeWord("2026-12-16", "2026-12-25")).toBe("12월 16일 ~ 25일");
    expect(dayRangeWord("2026-12-26", "2027-01-04")).toBe("12월 26일 ~ 1월 4일");
  });

  it("순번이 범위 밖이어도 0~59로 접는다", () => {
    const cells = ganjiGrid([]);
    expect(rowProgressOf(cells, 61).row).toBe(0);
    expect(rowProgressOf(cells, -1).col).toBe(9);
  });
});
