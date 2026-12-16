import { describe, expect, it } from "vitest";
import { sajuYearOf, TERM_NEED, termBoardOf, termProgressOf, termSpanOf } from "@/lib/stats/jeolgi";

// 명세 70 절기 도장. 날짜는 엔진 계산(2026 대설 12-07, 동지 12-22, 2027 소한 01-05, 대한 01-20, 입춘 02-04)
describe("절기 도장", () => {
  it("그날이 든 절기의 첫날 · 끝날", () => {
    expect(termSpanOf("2026-12-17")).toEqual({ name: "대설", from: "2026-12-07", to: "2026-12-21" });
    expect(termSpanOf("2026-12-22")).toEqual({ name: "동지", from: "2026-12-22", to: "2027-01-04" });
    expect(termSpanOf("2027-01-04").name).toBe("동지");
    expect(termSpanOf("2027-02-04")).toMatchObject({ name: "입춘", from: "2027-02-04" });
  });

  it("절기 안에 쓴 날만 센다 — 이어지지 않아도, 같은 날이 겹쳐도", () => {
    const dates = ["2026-12-06", "2026-12-07", "2026-12-09", "2026-12-09", "2026-12-15", "2026-12-21", "2026-12-22"];
    const p = termProgressOf(dates, "2026-12-17");
    expect(p).toMatchObject({ name: "대설", count: 4, need: TERM_NEED, done: false, justDone: false });
    const q = termProgressOf([...dates, "2026-12-17"], "2026-12-17");
    expect(q).toMatchObject({ count: 5, done: true, justDone: true });
    const r = termProgressOf([...dates, "2026-12-17", "2026-12-18"], "2026-12-17");
    expect(r).toMatchObject({ count: 6, done: true, justDone: false });
  });

  it("사주의 해는 입춘에 바뀐다", () => {
    expect(sajuYearOf("2026-12-17")).toBe(2026);
    expect(sajuYearOf("2027-02-03")).toBe(2026);
    expect(sajuYearOf("2027-02-04")).toBe(2027);
  });

  it("판은 입춘부터 대한까지 24칸, 칸은 빈틈없이 이어진다", () => {
    const b = termBoardOf(["2026-12-07", "2026-12-08", "2026-12-10", "2026-12-12", "2026-12-17", "2026-12-23"], "2026-12-17");
    expect(b).toMatchObject({ year: 2026, yearKo: "병오", done: 1 });
    expect(b.cells).toHaveLength(24);
    expect(b.cells[0]).toMatchObject({ name: "입춘", from: "2026-02-04", future: false, now: false });
    expect(b.cells[23]).toMatchObject({ name: "대한", from: "2027-01-20", to: "2027-02-03", future: true });
    for (let k = 1; k < 24; k++) expect(b.cells[k]!.from > b.cells[k - 1]!.to).toBe(true);
    const now = b.cells.filter((c) => c.now);
    expect(now).toHaveLength(1);
    expect(now[0]).toMatchObject({ name: "대설", count: 5, done: true });
    expect(b.cells.find((c) => c.name === "동지")).toMatchObject({ count: 1, future: true });
  });

  it("입춘이 지나면 새 판", () => {
    const b = termBoardOf(["2027-02-04"], "2027-02-04");
    expect(b).toMatchObject({ year: 2027, yearKo: "정미", done: 0 });
    expect(b.cells[0]).toMatchObject({ name: "입춘", now: true, count: 1 });
  });
});
