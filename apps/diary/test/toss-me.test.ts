// 앱인토스 창구 GET /api/toss/me (나 탭): 인증 없음 401, 생년월일 없음, 기록 0개, 다른 사용자 자료가 섞이지 않음,
// 주소의 m · d · saved 읽기, 응답이 JSON을 거쳐도 계산값(me-view.ts)과 같은 것. 실제 DB · 모델 · 바깥 서비스를 부르지 않는다.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createTossFake, unscopedOps } from "./helpers/toss-fake";

const db = createTossFake();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminClient: () => db.client }));

import * as me from "@/app/api/toss/me/route";
import * as profile from "@/app/api/toss/profile/route";
import type { EntryRow, SajuProfileRow, StatsEntry } from "@/lib/db";
import { dayGanji } from "@/lib/ganji";
import { addDays } from "@/lib/time";
import type { MeResponse, MeView } from "@/lib/toss/contract";
import { fortuneScoresFrom, meQueryOf, meViewOf } from "@/lib/toss/me-view";
import { issueToken } from "@/lib/toss/token";

// 나 화면 계산(만세력 · 앞날 예상 · 통계)을 통째로 돌리는 시험이라, 전체를 함께 돌리면 5초를 넘길 때가 있다(2026-12-16)
vi.setConfig({ testTimeout: 20_000 });

const ENV_KEYS = ["TOSS_SESSION_SECRET", "TOSS_ALLOWED_ORIGINS", "TOSS_DEV_AUTH", "VERCEL_ENV"] as const;
const savedEnv: Record<string, string | undefined> = {};
/** 2026-12-02 12:00 KST (수요일) */
const NOON = new Date("2026-12-02T03:00:00Z");
const TODAY = "2026-12-02";
const A = "user-a";
const B = "user-b";
let tokenA = "";
let tokenB = "";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOON);
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
  process.env.TOSS_SESSION_SECRET = "k".repeat(48);
  db.reset();
  db.rowsOf("night_toss_users").push({ toss_key: "dev:a", user_id: A }, { toss_key: "dev:b", user_id: B });
  db.users.push({ id: A }, { id: B });
  tokenA = issueToken(A).token;
  tokenB = issueToken(B).token;
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  vi.restoreAllMocks();
});

function req(path: string, init: { method?: string; token?: string | null; body?: unknown } = {}): Request {
  const headers: Record<string, string> = {};
  if (init.token !== null) headers.authorization = `Bearer ${init.token ?? tokenA}`;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`https://fate-diary.com${path}`, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
}

const BIRTH = { gender: "female", calendar: "solar", birthYear: 1995, birthMonth: 3, birthDay: 15, birthHour: 9, birthMinute: 30, city: "seoul" };
const saveProfile = (token = tokenA, body: Record<string, unknown> = BIRTH) => profile.PUT(req("/api/toss/profile", { method: "PUT", token, body }));
const getMe = async (query = "", token = tokenA) => {
  const res = await me.GET(req(`/api/toss/me${query}`, { token }));
  expect(res.status).toBe(200);
  return (await res.json()) as MeResponse;
};
/** night_entries 한 줄 (저장 창구가 쓰는 것과 같은 열) */
function entryRow(userId: string, date: string, happiness: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const g = dayGanji(date);
  return { id: `${userId}-${date}`, user_id: userId, entry_date: date, happiness, moods: [], note: null, day_ganji_index: g.index, day_stem: g.stemKo, day_branch: g.branchKo, tomorrow_note: null, states: null, ...extra };
}
const put = (...rows: Record<string, unknown>[]) => db.rowsOf("night_entries").push(...rows);

describe("인증", () => {
  test("토큰이 없거나 틀리면 401 — 아무 표도 읽지 않는다", async () => {
    await saveProfile();
    db.ops.length = 0;
    for (const token of [null, "not-a-token", `${tokenA}x`]) {
      const res = await me.GET(req("/api/toss/me", { token }));
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: expect.any(String) });
    }
    expect(db.ops.filter((o) => o.table !== "night_toss_users")).toEqual([]);
  });

  test("계정을 지운 사용자의 남은 토큰도 401", async () => {
    db.tables.night_toss_users = db.rowsOf("night_toss_users").filter((r) => r.user_id !== A);
    expect((await me.GET(req("/api/toss/me"))).status).toBe(401);
  });

  test("OPTIONS 사전 요청에 답한다", async () => {
    const res = me.OPTIONS(new Request("https://fate-diary.com/api/toss/me", { method: "OPTIONS", headers: { origin: "http://localhost:5183" } }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:5183");
  });
});

describe("GET /api/toss/me", () => {
  test("생년월일이 없으면 profile=null, me=null (화면이 온보딩으로 보낸다)", async () => {
    put(entryRow(A, TODAY, 7));
    expect(await getMe()).toEqual({ today: TODAY, profile: null, me: null });
  });

  test("기록 0개: 빈 통계 · 빈 목록 · 닫힌 물음 인장. 만세력과 앞날 예상은 생년월일만으로 나온다", async () => {
    await saveProfile();
    const body = await getMe();
    expect(body.today).toBe(TODAY);
    expect(body.profile).toMatchObject({ name: "손님", dayGanjiKo: expect.stringMatching(/^[가-힣]{2}$/) });
    const v = body.me as MeView;
    expect(v.insight).toEqual({ open: false, left: 7, unlockDays: 7 });
    expect(v.habitThisMonth).toBe(0);
    expect(v.streak.current).toBe(0);
    expect(v.records).toEqual([]);
    expect(v.stats.highlights.total).toBe(0);
    expect(v.stats.fitPercent).toBe(0);
    expect(v.stats.moods).toEqual([]);
    expect(v.stats.chartReady).toBe(false);
    expect(v.stats.accuracy.answered).toBe(0);
    expect(v.grid.filled).toBe(0);
    expect(v.grid.cells).toHaveLength(60);
    expect(v.grid.todayIndex).toBe(dayGanji(TODAY).index);
    expect(v.bestDay).toBeNull();
    expect(v.worstDay).toBeNull();
    expect(v.saved).toBeNull();
    // 달력: 이번 달, 지난 날 · 오늘만 days에 있다(앞날은 없다). 전부 기록 없음
    expect(v.calendar.month).toMatchObject({ ym: "2026-12", year: 2026, month: 12, count: 0, mean: null, next: "2027-01" });
    expect(Object.keys(v.calendar.days).sort()).toEqual(["2026-12-01", "2026-12-02"]);
    expect(Object.values(v.calendar.days).every((d) => d.entry === null && /^[가-힣]{2}$/.test(d.ganjiKo))).toBe(true);
    // 만세력: 네 기둥 · 다섯 힘
    expect(v.chart.columns).toHaveLength(4);
    expect(v.chart.power).toHaveLength(5);
    // 앞날 예상: 내일부터 30일 안, 까닭 한 줄과 얼굴 — 점수는 내보내지 않는다
    expect(v.forecast.best.length).toBeGreaterThan(0);
    for (const f of [...v.forecast.best, ...v.forecast.worst]) {
      expect(f.date > TODAY && f.date <= addDays(TODAY, 30)).toBe(true);
      expect(f).toEqual({ date: f.date, label: expect.stringMatching(/^\d{1,2}월 \d{1,2}일$/), ganjiKo: dayGanji(f.date).ko, faceSrc: `/faces/${dayGanji(f.date).ko}.webp`, reason: expect.any(String) });
    }
    expect(Object.keys(v.forecast.marks).sort()).toEqual([...v.forecast.best, ...v.forecast.worst].map((f) => f.date).sort());
    expect(unscopedOps(db.ops, A)).toEqual([]);
  });

  test("다른 사용자의 기록 · 운세 점수 · 투표는 섞이지 않는다 — 모든 읽기가 내 user_id로 걸린다", async () => {
    await saveProfile();
    await saveProfile(tokenB, { ...BIRTH, birthYear: 1988, birthMonth: 7, birthDay: 2, name: "남" });
    put(
      entryRow(A, TODAY, 8, { moods: ["기쁨"], note: "내 오늘", states: { pace: 3 }, tomorrow_note: "내 쪽지" }),
      entryRow(A, "2026-12-01", 6, { note: "내 어제" }),
      entryRow(A, "2026-11-20", 3, { moods: ["피곤함"], note: "내 지난달" }),
    );
    for (let i = 0; i < 12; i++) put(entryRow(B, addDays(TODAY, -i), 1, { moods: ["남의기분"], note: `남의 기록 ${i}`, tomorrow_note: "남의 쪽지" }));
    db.rowsOf("night_fortunes").push(
      { user_id: A, fortune_date: "2026-12-01", score: 7 },
      { user_id: B, fortune_date: "2026-12-01", score: 2 },
      { user_id: B, fortune_date: TODAY, score: 1 },
    );
    db.rowsOf("night_fortune_feedback").push(
      { user_id: A, fortune_date: "2026-12-01", vote: 1 },
      { user_id: B, fortune_date: "2026-12-01", vote: -1 },
      { user_id: B, fortune_date: TODAY, vote: -1 },
    );
    db.ops.length = 0;

    const body = await getMe();
    const text = JSON.stringify(body);
    expect(text).not.toContain("남의");
    expect(body.profile?.name).toBe("손님");
    const v = body.me as MeView;
    expect(v.records.map((r) => r.date)).toEqual([TODAY, "2026-12-01", "2026-11-20"]);
    expect(v.records[0]).toEqual({ date: TODAY, ganjiKo: dayGanji(TODAY).ko, entry: { happiness: 8, moods: ["기쁨"], note: "내 오늘", areas: null, states: { pace: 3 }, tomorrowNote: "내 쪽지" } });
    expect(v.stats.highlights.total).toBe(3);
    expect(v.grid.filled).toBe(3);
    expect(v.insight).toEqual({ open: false, left: 4, unlockDays: 7 });
    expect(v.habitThisMonth).toBe(2);
    expect(v.streak.current).toBe(2);
    expect(v.calendar.month.count).toBe(2);
    expect(v.calendar.days[TODAY]?.entry?.note).toBe("내 오늘");
    expect(v.bestDay).toMatchObject({ date: TODAY, happiness: 8, label: "12월 2일" });
    expect(v.worstDay).toMatchObject({ date: "2026-11-20", happiness: 3 });
    expect(v.stats.accuracy).toMatchObject({ answered: 1, hit: 1 });
    expect(v.stats.moods.map((m) => m.mood)).not.toContain("남의기분");
    // 읽기는 전부 내 사용자로 걸렸고, 쓰기는 없다
    expect(db.ops.length).toBeGreaterThan(0);
    expect(db.ops.every((o) => o.op === "select")).toBe(true);
    expect(unscopedOps(db.ops, A)).toEqual([]);

    // 같은 창구를 B의 토큰으로 부르면 B의 것만
    const other = await getMe("", tokenB);
    expect(other.profile?.name).toBe("남");
    expect(other.me?.records).toHaveLength(12);
    expect(JSON.stringify(other)).not.toContain("내 오늘");
  });

  test("주소로 사용자를 바꿀 수 없다 — user_id · userId를 붙여도 내 것만 온다", async () => {
    await saveProfile();
    await saveProfile(tokenB);
    put(entryRow(A, TODAY, 8, { note: "내 것" }), entryRow(B, TODAY, 2, { note: "남의 것" }));
    const body = await getMe(`?user_id=${B}&userId=${B}`);
    expect(body.me?.records.map((r) => r.entry.note)).toEqual(["내 것"]);
  });

  test("m: 달력의 달을 고른다. 잘못됐거나 다음 달보다 뒤면 이번 달. d: 그날이 든 달(앞날은 무시)", async () => {
    await saveProfile();
    put(entryRow(A, "2026-11-20", 3, { note: "지난달" }), entryRow(A, TODAY, 8));
    const nov = (await getMe("?m=2026-11")).me as MeView;
    expect(nov.calendar.month).toMatchObject({ ym: "2026-11", count: 1, next: "2026-12" });
    expect(nov.calendar.days["2026-11-20"]?.entry?.note).toBe("지난달");
    expect(Object.keys(nov.calendar.days)).toHaveLength(30);
    // 다음 달은 볼 수 있다(앞날 도장) — 지난 날이 없으니 days는 비어 있다
    const jan = (await getMe("?m=2027-01")).me as MeView;
    expect(jan.calendar.month.ym).toBe("2027-01");
    expect(jan.calendar.days).toEqual({});
    for (const bad of ["?m=2027-02", "?m=abc", "?m=2026-13", "?d=2026-12-25", "?d=x"]) {
      expect(((await getMe(bad)).me as MeView).calendar.month.ym).toBe("2026-12");
    }
    expect(((await getMe("?d=2026-11-20&m=2026-12")).me as MeView).calendar.month.ym).toBe("2026-11");
    // 어느 달을 보든 전체 기록 · 통계는 같다
    expect(nov.records.map((r) => r.date)).toEqual([TODAY, "2026-11-20"]);
  });

  test("saved: 방금 저장한 날의 축하 재료. 그날 내 기록이 없거나 앞날이면 없다", async () => {
    await saveProfile();
    await saveProfile(tokenB);
    put(
      entryRow(A, TODAY, 9, { moods: ["기쁨", "평온"], note: "좋은 날" }),
      entryRow(A, "2026-12-01", 6),
      entryRow(A, "2026-11-30", 4),
      entryRow(B, "2026-11-29", 1, { note: "남의 것" }),
    );
    const g = dayGanji(TODAY);
    // 명세 69: 그날이 든 도장판 줄(열흘)의 진척 — 세 기록 중 같은 줄에 든 칸만 찬다
    const met = [TODAY, "2026-12-01", "2026-11-30"].map((d) => dayGanji(d).index);
    const rowStart = Math.floor(g.index / 10) * 10;
    const v = (await getMe(`?d=${TODAY}&saved=${TODAY}`)).me as MeView;
    expect(v.saved).toEqual({
      date: TODAY,
      ganjiKo: g.ko,
      ganjiHanja: g.hanja,
      cardSrc: `/cards-square/${g.ko}.webp?v=2`,
      when: "오늘",
      whenKind: "today",
      happiness: 9,
      recentHappiness: [6, 4],
      signatureTail: "9|기쁨,평온|좋은 날|",
      morning: null,
      unlockLeft: 4,
      row: {
        row: rowStart / 10,
        col: g.index % 10,
        filled: Array.from({ length: 10 }, (_, c) => met.includes(rowStart + c)),
        justFilled: false,
        rowsDone: 0,
        from: addDays(TODAY, -(g.index % 10)),
        to: addDays(TODAY, 9 - (g.index % 10)),
      },
    });
    // 명세 65: 그날 운세 캐시가 있으면 headline이 실린다 — 남의 운세는 안 실린다, headline 없는 옛 캐시는 null
    db.rowsOf("night_fortunes").push(
      { user_id: B, fortune_date: TODAY, score: 2, content: { headline: "남의 운세" } },
      { user_id: A, fortune_date: "2026-12-01", score: 5, content: { band: "무난" } },
    );
    expect(((await getMe(`?saved=${TODAY}`)).me as MeView).saved?.morning).toBeNull();
    db.rowsOf("night_fortunes").push({ user_id: A, fortune_date: TODAY, score: 7, content: { headline: "  말이 부드럽게 나오는 날이에요 " } });
    expect(((await getMe(`?saved=${TODAY}`)).me as MeView).saved?.morning).toBe("말이 부드럽게 나오는 날이에요");
    expect(((await getMe("?saved=2026-12-01")).me as MeView).saved?.morning).toBeNull();
    expect(((await getMe("?saved=2026-12-01")).me as MeView).saved).toMatchObject({ when: "어제", whenKind: "yesterday", recentHappiness: [9, 4] });
    expect(((await getMe("?saved=2026-11-30")).me as MeView).saved).toMatchObject({ when: "11월 30일", whenKind: "past" });
    // 남의 기록만 있는 날 · 앞날 · 엉터리
    for (const bad of ["?saved=2026-11-29", "?saved=2026-12-03", "?saved=abc", ""]) expect(((await getMe(bad)).me as MeView).saved).toBeNull();
  });

  test("기록 30개 넘음: 물음 인장이 열리고, 응답은 JSON을 거쳐도 me-view의 계산값과 같다", async () => {
    await saveProfile();
    // 지어낸 기록 40일치(이틀에 하루는 건너뛰지 않는다 — 날마다), 운세 점수 · 투표 조금
    for (let i = 0; i < 40; i++) {
      const date = addDays(TODAY, -i);
      put(entryRow(A, date, 1 + ((i * 7) % 10), { moods: i % 3 ? ["평온"] : ["기쁨", "피곤함"], note: i % 4 ? null : `메모 ${i}`, states: i % 5 ? null : { pace: 3, tags: ["treat"] } }));
      if (i > 0 && i % 2) db.rowsOf("night_fortunes").push({ user_id: A, fortune_date: date, score: 3 + (i % 6) });
      if (i > 0 && i % 6 === 0) db.rowsOf("night_fortune_feedback").push({ user_id: A, fortune_date: date, vote: i % 12 ? 1 : -1 });
    }
    const body = await getMe();
    const v = body.me as MeView;
    expect(v.insight).toEqual({ open: true, left: 0, unlockDays: 7 });
    expect(v.records).toHaveLength(40);
    expect(v.stats.highlights.total).toBe(40);
    expect(v.stats.chartReady).toBe(true);
    expect(v.stats.series.length).toBeGreaterThan(0);
    expect(v.streak.current).toBe(40);
    expect(v.grid.filled).toBe(40);
    expect(v.happy).toBeTruthy();
    expect(v.versus).toBeTruthy();

    // 같은 행으로 순수 함수를 직접 부른 값과 같다 — Map · NaN처럼 JSON에서 사라지는 값이 없다
    const mine = <T,>(table: string) => db.rowsOf(table).filter((r) => r.user_id === A) as unknown as T[];
    const desc = [...mine<EntryRow>("night_entries")].sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1));
    const from = fortuneScoresFrom(TODAY);
    const direct = meViewOf({
      today: TODAY,
      ...meQueryOf({}, TODAY),
      profile: mine<SajuProfileRow>("night_saju_profiles")[0]!,
      all: desc as unknown as StatsEntry[],
      fortuneScores: mine<{ fortune_date: string; score: number }>("night_fortunes").filter((f) => f.fortune_date >= from).sort((a, b) => (a.fortune_date < b.fortune_date ? -1 : 1)),
      monthEntries: desc.filter((e) => e.entry_date.startsWith("2026-12")).reverse(),
      savedEntry: null,
      recent: [],
      votes: mine<{ fortune_date: string; vote: 1 | -1 }>("night_fortune_feedback").sort((a, b) => (a.fortune_date < b.fortune_date ? 1 : -1)),
      recordRows: desc,
    });
    expect(v).toEqual(JSON.parse(JSON.stringify(direct)));
    expect(JSON.stringify(direct)).not.toMatch(/NaN|Infinity/);
    expect(from).toBe("2025-12-01");
  });
});
