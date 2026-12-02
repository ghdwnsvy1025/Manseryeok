import { describe, expect, test } from "vitest";
import { gapNotice, LONG_GAP_DAYS } from "@/lib/gap";

const TODAY = "2026-11-21";

describe("빠뜨린 날 알림", () => {
  test("기록이 하나도 없거나 오늘 것뿐이면 알리지 않는다", () => {
    expect(gapNotice([], TODAY, false)).toBeNull();
    expect(gapNotice([TODAY], TODAY, false)).toBeNull();
  });

  test("어제 썼으면 알리지 않는다", () => {
    expect(gapNotice(["2026-11-20", "2026-11-18"], TODAY, false)).toBeNull();
  });

  test("어제가 비어 있으면 어제 하루만 알린다 — 오늘 이미 썼어도", () => {
    expect(gapNotice(["2026-11-19"], TODAY, false)).toEqual({ kind: "yesterday", date: "2026-11-20" });
    expect(gapNotice([TODAY, "2026-11-19"], TODAY, false)).toEqual({ kind: "yesterday", date: "2026-11-20" });
    // 7일 전까지는 "어제"
    expect(gapNotice(["2026-11-14"], TODAY, false)).toEqual({ kind: "yesterday", date: "2026-11-20" });
  });

  test("7일 넘게 비었으면 오랜만 — 빈 날을 채우라고 하지 않는다. 오늘 썼으면 아무 말도 없다", () => {
    expect(LONG_GAP_DAYS).toBe(7);
    expect(gapNotice(["2026-11-13"], TODAY, false)).toEqual({ kind: "long", days: 8 });
    expect(gapNotice(["2026-10-01", "2026-09-30"], TODAY, false)).toEqual({ kind: "long", days: 51 });
    expect(gapNotice([TODAY, "2026-11-13"], TODAY, false)).toBeNull();
  });

  test("새벽 '어젯밤' 안내가 떠 있으면 내지 않는다", () => {
    expect(gapNotice(["2026-11-19"], TODAY, true)).toBeNull();
    expect(gapNotice(["2026-10-01"], TODAY, true)).toBeNull();
  });
});
