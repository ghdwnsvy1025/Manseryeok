// 명세 67 2판 (2026-12-16 주인 "글보다 그림 · 도표 · 기호, 좋은 것 · 불리한 것을 써도 되고, 월운도"):
// 해 = 이름 한 줄 + 좋은 것 / 조심할 것 영역, 달 = 절기 달 12개(얼굴 · 좋음/보통/조심 · 영역). 점수 숫자는 밖으로 나가지 않는다
import { describe, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { computeProfile } from "@/lib/profile";
import { FLOW_AREAS, YEAR_NAME, yearFlowOf, yearFlowYearOf } from "@/lib/saju/yearFlow";

const base = { name: "x", gender: "female" as const, calendar: "solar" as const, isLeapMonth: false, birthMinute: 30, city: "seoul" as const };
function pillarsOf(birthYear: number, birthMonth: number, birthDay: number, birthHour: number | null) {
  const c = computeProfile({ ...base, birthYear, birthMonth, birthDay, birthHour, birthMinute: birthHour === null ? null : 30 });
  if (!c.ok) throw new Error("profile");
  return c.value.pillars;
}
const TERMS = ["입춘", "경칩", "청명", "입하", "망종", "소서", "입추", "백로", "한로", "입동", "대설", "소한"];

describe("어느 해를 보여 주나", () => {
  test("12월은 다음 해, 그 밖에는 그 해", () => {
    expect(yearFlowYearOf("2026-12-01")).toBe(2027);
    expect(yearFlowYearOf("2026-12-31")).toBe(2027);
    expect(yearFlowYearOf("2027-01-10")).toBe(2027);
    expect(yearFlowYearOf("2027-11-30")).toBe(2027);
  });
});

describe("올해 흐름 한 장", () => {
  const pillars = pillarsOf(1995, 3, 14, 9);
  const f = yearFlowOf(pillars, "2026-12-15")!;

  test("2027 정미년 = 붉은 양의 해, 이름은 사전에서", () => {
    expect(f).not.toBeNull();
    expect(f.year).toBe(2027);
    expect(f.ganji).toBe("丁未");
    expect(f.ganjiKo).toBe("정미");
    expect(f.nickname).toBe("붉은 양의 해");
    expect(f.name).toBe(YEAR_NAME[f.stemGod]);
  });

  test("올해 좋은 것 / 조심할 것: 다섯 영역 안, 겹치지 않고, 정해진 순서", () => {
    for (const list of [f.good, f.caution]) {
      expect(list.every((a) => (FLOW_AREAS as readonly string[]).includes(a))).toBe(true);
      expect([...list].sort((a, b) => FLOW_AREAS.indexOf(a) - FLOW_AREAS.indexOf(b))).toEqual(list);
    }
    expect(f.good.filter((a) => f.caution.includes(a))).toEqual([]);
    expect(f.good.length + f.caution.length).toBeGreaterThan(0);
  });

  test("월운 열두 달: 입춘 달부터 소한 달까지 날짜 순, 얼굴 · 칸 이름 · 기간", () => {
    expect(f.months).toHaveLength(12);
    expect(f.months.map((m) => m.term)).toEqual(TERMS);
    expect(f.months.map((m) => m.label)).toEqual(["2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월", "1월"]);
    expect(f.months[0]!.ganji).toBe("壬寅"); // 丁년 寅월 = 壬寅
    for (const [i, m] of f.months.entries()) {
      expect(m.faceSrc).toBe(`/faces/${m.ganjiKo}.webp`);
      expect(m.start < m.end).toBe(true);
      if (i > 0) expect(f.months[i - 1]!.end < m.start).toBe(true);
      expect(m.range).toMatch(/^(이듬해 )?\d{1,2}월 \d{1,2}일 ~ (이듬해 )?\d{1,2}월 \d{1,2}일$/);
      expect(m.range.includes("이듬해")).toBe(m.end > "2027-12-31");
      expect(["good", "normal", "caution"]).toContain(m.level);
      expect(m.good.filter((a) => m.caution.includes(a))).toEqual([]);
    }
    expect(f.months[10]!.range).toMatch(/^12월 \d+일 ~ 이듬해 1월 \d+일$/);
    expect(f.months[11]!.range).toMatch(/^이듬해 1월 \d+일 ~ 2월 \d+일$/);
  });

  test("오늘이 든 달: 12월에 다음 해를 보면 없음, 그 해 안이면 그 칸", () => {
    expect(f.now).toBeNull();
    const g = yearFlowOf(pillars, "2027-04-20")!;
    expect(g.months[g.now!]!.term).toBe("청명");
    expect(yearFlowOf(pillars, "2027-01-10")!.now).toBeNull(); // 소한 달(2027-01-05~)은 2026 사주 해의 달 — 2027 낱장 밖
  });

  test("점수 숫자 · 판정 낱말은 밖으로 나가지 않는다", () => {
    const json = JSON.stringify(f);
    expect(json).not.toMatch(/유리|주의|어려움|보통|점수|합계|score|verdict/);
  });

  test("시간을 몰라도 낱장이 나온다", () => {
    const g = yearFlowOf(pillarsOf(1990, 7, 2, null), "2027-01-05");
    expect(g).not.toBeNull();
    expect(g!.year).toBe(2027);
    expect(g!.months).toHaveLength(12);
  });

  test("열 가지 일간 모두 이름이 있다", () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 10; d++) {
      const g = yearFlowOf(pillarsOf(1990, 1, d, 12), "2026-12-15");
      expect(g).not.toBeNull();
      seen.add(g!.stemGod);
    }
    expect(seen.size).toBe(10);
  });

  test("이름에 비유 · 어려운 말이 없다 (2026-12-16 주인 \"쉬운 말로\")", () => {
    expect(Object.values(YEAR_NAME).join(" ")).not.toMatch(/기운|바탕|깔려|온도|단단해|걸음|틀을/);
  });

  test("원국이 없으면 null", () => {
    expect(yearFlowOf(null, "2026-12-15")).toBeNull();
  });
});
