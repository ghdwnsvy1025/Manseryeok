// 7판(명세 74 · 75 · 76): 오늘의 질문 · 60일 전 같은 날의 한 줄. 쉬어도 이어지는 연속은 stats-extra.test.ts
import { describe, expect, it } from "vitest";
import { DAY_QUESTIONS, daysBetween, dayQuestionOf, lookBackDateOf, lookBackOf, questionOf } from "@/lib/stats/question";
import { dayGanji } from "@/lib/ganji";
import { addDays } from "@/lib/time";

describe("오늘의 질문 (명세 75)", () => {
  it("60갑자마다 하나, 겹치는 질문 없음", () => {
    expect(DAY_QUESTIONS).toHaveLength(60);
    expect(new Set(DAY_QUESTIONS).size).toBe(60);
  });
  it("운세 · 흉 · 점수 · 조심 말이 없다", () => {
    for (const q of DAY_QUESTIONS) expect(q).not.toMatch(/운세|흉|점수|조심|나쁜|불운|%/);
  });
  it("갑자 = 0, 순번이 60을 넘으면 돈다", () => {
    expect(questionOf(0)).toBe("오늘 처음 해 본 일은?");
    expect(questionOf(60)).toBe(questionOf(0));
    expect(dayQuestionOf("을축", 1)).toEqual({ tag: "을축일의 질문", text: "오늘 고마웠던 사람은?" });
  });
  it("같은 날짜면 같은 질문, 60일 뒤에도 같은 질문", () => {
    const d = "2026-12-17";
    expect(questionOf(dayGanji(d).index)).toBe(questionOf(dayGanji(addDays(d, 60)).index));
    expect(questionOf(dayGanji(d).index)).not.toBe(questionOf(dayGanji(addDays(d, 1)).index));
  });
});

describe("60일 전 같은 날 (명세 75)", () => {
  const today = "2026-12-17";
  const ti = dayGanji(today).index;
  const row = (d: string) => ({ entry_date: d, day_ganji_index: dayGanji(d).index });
  it("오늘 전 가장 최근의 같은 일진 날을 고른다", () => {
    const rows = [row(addDays(today, -120)), row(addDays(today, -60)), row(addDays(today, -1)), row(today)];
    expect(lookBackDateOf(rows, today, ti)).toBe(addDays(today, -60));
  });
  it("같은 일진 기록이 없으면 null", () => {
    expect(lookBackDateOf([row(addDays(today, -1))], today, ti)).toBeNull();
  });
  it("한 줄이 있으면 며칠 전인지와 함께, 비어 있으면 null", () => {
    const d = addDays(today, -60);
    expect(lookBackOf(d, "  새 운동화  ", today, "병자")).toEqual({ daysAgo: 60, ganjiKo: "병자", note: "새 운동화" });
    expect(lookBackOf(d, "   ", today, "병자")).toBeNull();
    expect(lookBackOf(d, null, today, "병자")).toBeNull();
    expect(lookBackOf(null, "글", today, "병자")).toBeNull();
  });
  it("날 수 세기", () => {
    expect(daysBetween("2026-10-18", "2026-12-17")).toBe(60);
    expect(daysBetween("2026-12-17", "2026-12-17")).toBe(0);
  });
});
