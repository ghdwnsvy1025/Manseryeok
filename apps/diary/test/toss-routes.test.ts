// 앱인토스 창구 (/api/toss/*): entry 저장 · 검증 오류 · 삭제, profile 저장, today의 ready/pending 갈래와 프로필 없음,
// vote · fortune-status, account 삭제가 다른 사용자 행을 건드리지 않는 것. 모델은 부르지 않는다(getTodayFortune 대역).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createTossFake, unscopedOps } from "./helpers/toss-fake";

const db = createTossFake();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminClient: () => db.client }));
// 운세 생성(모델 호출 · 캐시 쓰기)만 대역으로 — 지문 · 캐시 판정은 진짜 함수를 쓴다
const getTodayFortune = vi.fn(async (_req: Record<string, unknown>) => ({}));
vi.mock("@/lib/fortune", async (orig) => ({ ...(await orig<Record<string, unknown>>()), getTodayFortune: (req: Record<string, unknown>) => getTodayFortune(req) }));
const after = vi.fn();
vi.mock("next/server", () => ({ after: (task: unknown) => after(task) }));

import * as account from "@/app/api/toss/account/route";
import * as entry from "@/app/api/toss/entry/route";
import * as fortuneStatus from "@/app/api/toss/fortune-status/route";
import * as profile from "@/app/api/toss/profile/route";
import * as today from "@/app/api/toss/today/route";
import * as vote from "@/app/api/toss/vote/route";
import { USER_DELETABLE_TABLES, birthProfileOf, type SajuProfileRow } from "@/lib/db";
import { FORTUNE_VERSION, fingerprint } from "@/lib/fortune";
import { dayGanji } from "@/lib/ganji";
import { questionOf } from "@/lib/stats/question";
import { addDays } from "@/lib/time";
import { ENGINE_VERSION } from "@saju/engine";
import type { EntryGetResponse, EntrySaveResponse, ProfileView, TodayResponse } from "@/lib/toss/contract";
import { issueToken } from "@/lib/toss/token";

const ENV_KEYS = ["TOSS_SESSION_SECRET", "TOSS_ALLOWED_ORIGINS", "TOSS_DEV_AUTH", "VERCEL_ENV"] as const;
const saved: Record<string, string | undefined> = {};
/** 2026-12-02 12:00 KST (수요일) */
const NOON = new Date("2026-12-02T03:00:00Z");
const TODAY = "2026-12-02";
const YESTERDAY = "2026-12-01";
const A = "user-a";
const B = "user-b";
let tokenA = "";
let tokenB = "";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOON);
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  process.env.TOSS_SESSION_SECRET = "k".repeat(48);
  db.reset();
  getTodayFortune.mockClear();
  after.mockClear();
  db.rowsOf("night_toss_users").push({ toss_key: "dev:a", user_id: A }, { toss_key: "dev:b", user_id: B });
  db.users.push({ id: A }, { id: B });
  tokenA = issueToken(A).token;
  tokenB = issueToken(B).token;
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

function req(path: string, init: { method?: string; token?: string; body?: unknown } = {}): Request {
  const headers: Record<string, string> = { authorization: `Bearer ${init.token ?? tokenA}` };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`https://fate-diary.com${path}`, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
}

const BIRTH = { gender: "female", calendar: "solar", birthYear: 1995, birthMonth: 3, birthDay: 15, birthHour: 9, birthMinute: 30, city: "seoul" };
const saveProfile = (token = tokenA, body: Record<string, unknown> = BIRTH) => profile.PUT(req("/api/toss/profile", { method: "PUT", token, body }));
const saveEntry = (body: Record<string, unknown>, token = tokenA) => entry.PUT(req("/api/toss/entry", { method: "PUT", token, body }));
const entriesOf = (userId: string) => db.rowsOf("night_entries").filter((r) => r.user_id === userId);

describe("profile", () => {
  test("GET: 생년월일이 없으면 404", async () => {
    const res = await profile.GET(req("/api/toss/profile"));
    expect(res.status).toBe(404);
  });

  test("PUT: 검증 → 계산 → 저장. 내 사용자 행만 쓰고, 이름을 안 보내면 손님", async () => {
    const res = await saveProfile();
    expect(res.status).toBe(200);
    const view = (await res.json()) as ProfileView;
    expect(view.name).toBe("손님");
    expect(view.dayGanjiKo).toMatch(/^[가-힣]{2}$/);
    expect(view.dayGanjiHanja).toHaveLength(2);
    expect(view.cardSrc).toBe(`/cards-square/${view.dayGanjiKo}.webp?v=2`);
    expect(view.faceSrc).toBe(`/faces/${view.dayGanjiKo}.webp`);
    expect(view.characterSrc).toBe(`/characters/${view.dayGanjiKo}.webp`);
    expect(view.birth).toEqual({ gender: "female", calendar: "solar", isLeapMonth: false, birthYear: 1995, birthMonth: 3, birthDay: 15, birthHour: 9, birthMinute: 30, city: "seoul" });

    const rows = db.rowsOf("night_saju_profiles");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: A, name: "손님", birth_year: 1995, birth_hour: 9, birth_minute: 30, city: "seoul" });
    expect((rows[0]!.pillars as { day: { ko: string } }).day.ko).toBe(view.dayGanjiKo);
    expect(db.rowsOf("night_profiles")).toEqual([expect.objectContaining({ user_id: A, onboarded_at: expect.any(String) })]);
    expect(unscopedOps(db.ops, A)).toEqual([]);

    // 저장한 것을 GET이 같은 모양으로 돌려준다
    const got = (await (await profile.GET(req("/api/toss/profile"))).json()) as ProfileView;
    expect(got).toEqual(view);
  });

  test("PUT: 시 · 분을 둘 다 비우면 시각 모름, 문자열 숫자 · 음력 윤달 · 이름도 받는다", async () => {
    const res = await saveProfile(tokenA, { name: " 달빛 ", gender: "male", calendar: "lunar", isLeapMonth: true, birthYear: "2020", birthMonth: "4", birthDay: "10", birthHour: null, birthMinute: null });
    expect(res.status).toBe(200);
    const view = (await res.json()) as ProfileView;
    expect(view.name).toBe("달빛");
    expect(view.birth).toMatchObject({ calendar: "lunar", isLeapMonth: true, birthYear: 2020, birthHour: null, birthMinute: null, city: "seoul" });
    expect(db.rowsOf("night_saju_profiles")[0]).toMatchObject({ birth_hour: null, birth_minute: null, is_leap_month: true });
  });

  test.each([
    ["성별 없음", { ...BIRTH, gender: "" }, "gender"],
    ["달력 없음", { ...BIRTH, calendar: "x" }, "calendar"],
    ["없는 날", { ...BIRTH, birthMonth: 2, birthDay: 30 }, "date"],
    ["해가 범위 밖", { ...BIRTH, birthYear: 1800 }, "date"],
    ["소수", { ...BIRTH, birthDay: 1.5 }, "date"],
    ["시각이 범위 밖", { ...BIRTH, birthHour: 25 }, "time"],
    ["분만 보냄", { ...BIRTH, birthHour: null, birthMinute: 30 }, "time"],
    ["모르는 도시", { ...BIRTH, city: "atlantis" }, "city"],
    ["이름이 너무 긺", { ...BIRTH, name: "가".repeat(41) }, "name"],
  ])("PUT 검증 오류(%s) → 400 + field, 저장하지 않는다", async (_n, body, field) => {
    const res = await saveProfile(tokenA, body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String), field });
    expect(db.rowsOf("night_saju_profiles")).toHaveLength(0);
  });

  test("PUT: 본문의 user_id는 무시한다 — 사용자는 토큰에서만 온다", async () => {
    await saveProfile(tokenA, { ...BIRTH, user_id: B, userId: B });
    expect(db.rowsOf("night_saju_profiles").map((r) => r.user_id)).toEqual([A]);
  });
});

describe("entry", () => {
  const BODY = { entryDate: TODAY, happiness: 7, moods: ["기쁨", "평온"], states: { pace: 3, money: 1, tags: ["treat"] }, note: " 좋은 하루 ", tomorrowNote: "일찍 자자" };

  test("PUT: 저장하고 축하에 쓸 값을 돌려준다. 영역 · 약속 열은 건드리지 않는다", async () => {
    const res = await saveEntry(BODY);
    expect(res.status).toBe(200);
    const body = (await res.json()) as EntrySaveResponse;
    const g = dayGanji(TODAY);
    expect(body).toEqual({
      entry: { date: TODAY, happiness: 7, moods: ["기쁨", "평온"], note: "좋은 하루", states: { pace: 3, money: 1, tags: ["treat"] }, tomorrowNote: "일찍 자자", diary: null },
      ganjiKo: g.ko,
      sameGanjiTimes: 1,
      firstMeet: true,
      total: 1,
    });
    const rows = db.rowsOf("night_entries");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: A, entry_date: TODAY, happiness: 7, day_ganji_index: g.index, day_stem: g.stemKo, day_branch: g.branchKo });
    const upsert = db.ops.find((o) => o.table === "night_entries" && o.op === "upsert")!;
    expect(upsert.row).not.toHaveProperty("areas");
    expect(upsert.row).not.toHaveProperty("promise");
    expect(upsert.row).not.toHaveProperty("promise_text");
    // 명세 77: 일기를 안 보낸 옛 묶음 — 일기 열을 건드리지 않는다
    expect(upsert.row).not.toHaveProperty("diary");
    expect(unscopedOps(db.ops, A)).toEqual([]);
  });

  test("PUT · GET 명세 77: 일기를 보내면 저장하고 돌려준다. 다음 저장에서 안 보내면 그대로 남는다", async () => {
    await saveProfile();
    const saved = (await (await saveEntry({ ...BODY, note: "뿌듯", diary: "첫 줄 😆\n둘째 줄" })).json()) as EntrySaveResponse;
    expect(saved.entry).toMatchObject({ note: "뿌듯", diary: "첫 줄 😆\n둘째 줄" });
    await saveEntry({ ...BODY, note: "뿌듯" });
    const got = (await (await entry.GET(req(`/api/toss/entry?date=${TODAY}`))).json()) as EntryGetResponse;
    expect(got.entry).toMatchObject({ note: "뿌듯", diary: "첫 줄 😆\n둘째 줄" });
  });

  test("PUT: 같은 날을 다시 저장하면 고친다 — 행은 하나, 세는 값도 그대로. 지난 영역 · 약속 값은 남는다", async () => {
    db.rowsOf("night_entries").push({ user_id: A, entry_date: TODAY, happiness: 3, moods: [], note: null, day_ganji_index: dayGanji(TODAY).index, areas: { work: 4 }, promise: "kept", promise_text: "p" });
    const res = await saveEntry({ ...BODY, happiness: 9 });
    const body = (await res.json()) as EntrySaveResponse;
    expect(body).toMatchObject({ sameGanjiTimes: 1, firstMeet: false, total: 1 });
    expect(entriesOf(A)).toHaveLength(1);
    expect(entriesOf(A)[0]).toMatchObject({ happiness: 9, areas: { work: 4 }, promise: "kept", promise_text: "p" });
  });

  test("PUT: 같은 일진을 전에 만났으면 firstMeet=false, 횟수가 는다 (60일 전이 같은 일진)", async () => {
    const sixty = "2026-10-03";
    expect(dayGanji(sixty).index).toBe(dayGanji(TODAY).index);
    db.rowsOf("night_entries").push({ user_id: A, entry_date: sixty, happiness: 5, moods: [], day_ganji_index: dayGanji(sixty).index });
    // 다른 사용자의 같은 일진 기록은 세지 않는다
    db.rowsOf("night_entries").push({ user_id: B, entry_date: sixty, happiness: 5, moods: [], day_ganji_index: dayGanji(sixty).index });
    const body = (await (await saveEntry(BODY)).json()) as EntrySaveResponse;
    expect(body).toMatchObject({ sameGanjiTimes: 2, firstMeet: false, total: 2 });
  });

  test.each([
    ["행복도 없음", { ...BODY, happiness: undefined }],
    ["행복도 범위 밖", { ...BODY, happiness: 11 }],
    ["내일 날짜", { ...BODY, entryDate: "2026-12-03" }],
    ["없는 날짜", { ...BODY, entryDate: "2026-02-30" }],
    ["너무 오래된 날짜", { ...BODY, entryDate: "2019-12-31" }],
    ["목록에 없는 기분", { ...BODY, moods: ["기쁨", "<script>"] }],
    ["목록에 없는 상태", { ...BODY, states: { hack: 3 } }],
    ["상태 값 범위 밖", { ...BODY, states: { pace: 4 } }],
    ["메모가 너무 긺", { ...BODY, note: "가".repeat(501) }],
    ["쪽지가 너무 긺", { ...BODY, tomorrowNote: "가".repeat(101) }],
  ])("PUT 검증 오류(%s) → 400, 저장하지 않는다", async (_n, body) => {
    const res = await saveEntry(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
    expect(db.rowsOf("night_entries")).toHaveLength(0);
    expect(db.ops.some((o) => o.op === "upsert")).toBe(false);
  });

  test("PUT: 본문으로 영역 · 약속 · 다른 사용자를 보내도 쓰지 않는다", async () => {
    await saveEntry({ ...BODY, areas: { work: 5 }, promise: "kept", promiseText: "x", user_id: B });
    const row = db.rowsOf("night_entries")[0]!;
    expect(row.user_id).toBe(A);
    expect(row).not.toHaveProperty("areas");
    expect(row).not.toHaveProperty("promise");
  });

  test("DELETE: 그 날짜의 내 기록만 지운다 — 다른 사용자의 같은 날 기록은 남는다", async () => {
    db.rowsOf("night_entries").push(
      { user_id: A, entry_date: TODAY, happiness: 7, moods: [] },
      { user_id: A, entry_date: YESTERDAY, happiness: 5, moods: [] },
      { user_id: B, entry_date: TODAY, happiness: 2, moods: [] },
    );
    const res = await entry.DELETE(req(`/api/toss/entry?date=${TODAY}`, { method: "DELETE" }));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(entriesOf(A).map((r) => r.entry_date)).toEqual([YESTERDAY]);
    expect(entriesOf(B)).toHaveLength(1);
    expect(unscopedOps(db.ops, A)).toEqual([]);
  });

  test("DELETE: 없는 날짜는 오류가 아니다(204). 날짜가 없거나 잘못됐으면 400이고 아무것도 지우지 않는다", async () => {
    db.rowsOf("night_entries").push({ user_id: A, entry_date: TODAY, happiness: 7, moods: [] });
    expect((await entry.DELETE(req(`/api/toss/entry?date=${YESTERDAY}`, { method: "DELETE" }))).status).toBe(204);
    for (const q of ["", "?date=", "?date=2026-13-01", "?date=2026-12-03", "?date=all"]) {
      expect((await entry.DELETE(req(`/api/toss/entry${q}`, { method: "DELETE" }))).status).toBe(400);
    }
    expect(entriesOf(A)).toHaveLength(1);
  });

  test("GET: 생년월일이 없으면 409 (쓰기 화면이 온보딩으로 보내는 자리)", async () => {
    expect((await entry.GET(req("/api/toss/entry"))).status).toBe(409);
  });

  test("GET: 날짜가 없으면 오늘. 기록이 있으면 같이, 다음 날은 없다", async () => {
    await saveProfile();
    await saveEntry(BODY);
    const body = (await (await entry.GET(req("/api/toss/entry"))).json()) as EntryGetResponse;
    expect(body).toEqual({
      date: TODAY,
      dateLabel: "12월 2일",
      ganjiKo: dayGanji(TODAY).ko,
      when: "today",
      entry: expect.objectContaining({ date: TODAY, happiness: 7, note: "좋은 하루" }),
      prevDate: YESTERDAY,
      nextDate: null,
    });
  });

  test("GET: 지난 날짜는 past, 앞뒤 날짜가 있다. 다른 사용자의 그날 기록은 보이지 않는다", async () => {
    await saveProfile();
    db.rowsOf("night_entries").push({ user_id: B, entry_date: "2026-11-20", happiness: 1, moods: [], note: "남의 메모" });
    const body = (await (await entry.GET(req("/api/toss/entry?date=2026-11-20"))).json()) as EntryGetResponse;
    expect(body).toMatchObject({ date: "2026-11-20", when: "past", entry: null, prevDate: "2026-11-19", nextDate: "2026-11-21" });
  });

  test("GET: 잘못됐거나 미래인 날짜는 오늘로 연다 (쓰기 화면과 같다)", async () => {
    await saveProfile();
    for (const d of ["2026-12-25", "nope", "2019-01-01"]) {
      const body = (await (await entry.GET(req(`/api/toss/entry?date=${d}`))).json()) as EntryGetResponse;
      expect(body).toMatchObject({ date: TODAY, when: "today" });
    }
  });

  test("GET: 새벽 4시 전에 날짜 없이 열면 어젯밤(어제 기록이 없을 때만)", async () => {
    await saveProfile();
    vi.setSystemTime(new Date("2026-12-01T16:30:00Z")); // 12월 2일 01:30 KST
    tokenA = issueToken(A).token; // 시계를 되돌렸으니 토큰도 그 시각에 낸 것으로 (앞날에 발급된 토큰은 거절된다)
    const carried = (await (await entry.GET(req("/api/toss/entry"))).json()) as EntryGetResponse;
    expect(carried).toMatchObject({ date: YESTERDAY, when: "last_night", nextDate: TODAY });
    // 날짜를 밝히면 그 날짜 그대로
    expect((await (await entry.GET(req(`/api/toss/entry?date=${TODAY}`))).json()) as EntryGetResponse).toMatchObject({ date: TODAY, when: "today" });
    // 어제 기록이 이미 있으면 오늘
    db.rowsOf("night_entries").push({ user_id: A, entry_date: YESTERDAY, happiness: 5, moods: [] });
    expect((await (await entry.GET(req("/api/toss/entry"))).json()) as EntryGetResponse).toMatchObject({ date: TODAY, when: "today" });
  });
});

describe("today", () => {
  const getToday = async (token = tokenA) => (await (await today.GET(req("/api/toss/today", { token }))).json()) as TodayResponse;
  const profileRow = (userId: string) => db.rowsOf("night_saju_profiles").find((r) => r.user_id === userId) as unknown as SajuProfileRow;
  const myFingerprint = (userId: string) => fingerprint(profileRow(userId).pillars, birthProfileOf(profileRow(userId)));
  const CONTENT = { version: "v4", date: TODAY, score: 7, band: "good", headline: "제목", body: "글", do: "하기", dont: "말기", source: "template", personal: { score: 0.5 }, fitPercent: 0 };

  test("프로필 없음: profile=null, fortune=null — 운세를 만들지 않는다. 날짜 · 일진은 서버가 정한다", async () => {
    const body = await getToday();
    const g = dayGanji(TODAY);
    expect(body).toMatchObject({
      today: TODAY,
      dateLabel: "12월 2일 수요일",
      ganji: { ko: g.ko, hanja: g.hanja, faceSrc: `/faces/${g.ko}.webp` },
      profile: null,
      fortune: null,
      recall: null,
      entry: null,
      carryDate: null,
      yesterdayNote: null,
      gap: null,
      fortuneVersion: FORTUNE_VERSION,
      fortuneDefaultOpen: true,
      news: { sameGanjiTimes: 0, metCards: 0, streak: 0 },
    });
    expect(getTodayFortune).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });

  test("pending: 캐시가 없으면 바로 답하고(지문), 생성은 응답 뒤(after)에 — 내 사용자로 시작한다", async () => {
    await saveProfile();
    const body = await getToday();
    expect(body.profile).toMatchObject({ name: "손님", birth: { birthYear: 1995 } });
    expect(body.fortune).toEqual({ status: "pending", fingerprint: myFingerprint(A) });
    expect(getTodayFortune).toHaveBeenCalledTimes(1);
    expect(getTodayFortune.mock.calls[0]![0]).toMatchObject({ date: TODAY, owner: { userId: A }, cached: null, pillars: profileRow(A).pillars, entries: [] });
    expect(after).toHaveBeenCalledTimes(1);
    expect(unscopedOps(db.ops, A)).toEqual([]);
  });

  test("pending: 지문이 다른 캐시(옛 원국)는 준비된 것이 아니다 — 그 행을 넘겨 다시 만든다", async () => {
    await saveProfile();
    db.rowsOf("night_fortunes").push({ id: "f1", user_id: A, fortune_date: TODAY, profile_fingerprint: "0".repeat(24), content: CONTENT });
    const body = await getToday();
    expect(body.fortune).toMatchObject({ status: "pending" });
    expect(getTodayFortune.mock.calls[0]![0]).toMatchObject({ cached: { id: "f1" } });
  });

  test("pending: 다른 사용자의 캐시는 내 것이 아니다", async () => {
    await saveProfile();
    await saveProfile(tokenB);
    db.rowsOf("night_fortunes").push({ id: "fb", user_id: B, fortune_date: TODAY, profile_fingerprint: myFingerprint(B), content: { ...CONTENT, headline: "남의 운세" } });
    const body = await getToday();
    expect(body.fortune).toMatchObject({ status: "pending" });
    expect(JSON.stringify(body)).not.toContain("남의 운세");
  });

  test("ready: 지문이 맞는 캐시가 있으면 카드 재료와 투표를 바로 준다 — 생성을 시작하지 않는다", async () => {
    await saveProfile();
    db.rowsOf("night_fortunes").push({ id: "f1", user_id: A, fortune_date: TODAY, profile_fingerprint: myFingerprint(A), content: CONTENT });
    db.rowsOf("night_fortune_feedback").push({ user_id: A, fortune_date: TODAY, vote: -1 }, { user_id: B, fortune_date: TODAY, vote: 1 });
    const body = await getToday();
    expect(body.fortune).toMatchObject({ status: "ready", vote: -1, content: { headline: "제목", score: 7, band: "good" } });
    expect(getTodayFortune).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
    expect(unscopedOps(db.ops, A)).toEqual([]);
  });

  test("ready: 내 기록 블록은 지금 기록으로 다시 센다(withLivePersonal) — 캐시의 점수 · 글은 그대로", async () => {
    await saveProfile();
    db.rowsOf("night_fortunes").push({ id: "f1", user_id: A, fortune_date: TODAY, profile_fingerprint: myFingerprint(A), content: { ...CONTENT, fitPercent: 99 } });
    const before = await getToday();
    for (let i = 1; i <= 12; i++) {
      const d = `2026-11-${String(i).padStart(2, "0")}`;
      const g = dayGanji(d);
      db.rowsOf("night_entries").push({ user_id: A, entry_date: d, happiness: 9, moods: [], day_ganji_index: g.index, day_stem: g.stemKo, day_branch: g.branchKo });
    }
    const afterEntries = await getToday();
    const fit = (b: TodayResponse) => (b.fortune?.status === "ready" ? b.fortune.content.fitPercent : null);
    expect(fit(before)).not.toBe(99);
    expect(fit(afterEntries)).not.toBe(fit(before));
    expect(afterEntries.fortune).toMatchObject({ status: "ready", content: { score: 7, headline: "제목" } });
  });

  test("오늘 기록 · 어젯밤 쪽지 · 소식은 내 기록으로만 센다", async () => {
    await saveProfile();
    const g = dayGanji(TODAY);
    const y = dayGanji(YESTERDAY);
    db.rowsOf("night_entries").push(
      { user_id: A, entry_date: TODAY, happiness: 8, moods: ["기쁨"], note: "오늘", day_ganji_index: g.index, states: { pace: 1 }, tomorrow_note: null },
      { user_id: A, entry_date: YESTERDAY, happiness: 6, moods: [], note: null, day_ganji_index: y.index, tomorrow_note: "내일은 산책" },
      { user_id: B, entry_date: TODAY, happiness: 1, moods: [], note: "남의 오늘", day_ganji_index: g.index },
      { user_id: B, entry_date: "2026-11-30", happiness: 1, moods: [], day_ganji_index: dayGanji("2026-11-30").index },
    );
    const body = await getToday();
    expect(body.entry).toEqual({ date: TODAY, happiness: 8, moods: ["기쁨"], note: "오늘", states: { pace: 1 }, tomorrowNote: null, diary: null });
    expect(body.yesterdayNote).toBe("내일은 산책");
    // 명세 72: 모은 카드 판의 바퀴(첫 판, 두 칸)
    // 명세 70 절기 칩은 뺐다(2026-12-17) — term을 보내지 않는다
    // 명세 74: 쉰 날 없는 연속 → rests 0
    expect(body.news).toEqual({ sameGanjiTimes: 1, metCards: 2, streak: 2, rests: 0, round: { round: 1, filled: 2 } });
    // 명세 73: 오늘 이미 썼으니 예고 띠지는 없다
    expect(body.cue).toBeNull();
    expect(body.gap).toBeNull();
    // 명세 75: 질문은 오늘 일진 것, 60일 전 한 줄은 오늘 이미 썼으니 없다
    expect(body.question).toEqual({ tag: `${g.ko}일의 질문`, text: questionOf(g.index) });
    expect(body.lookBack).toBeNull();
    expect(JSON.stringify(body)).not.toContain("남의 오늘");
  });

  test("명세 75: 오늘 아직 안 썼으면 60일 전 같은 일진 날의 내 한 줄 — 남의 글은 안 섞인다", async () => {
    await saveProfile();
    const g = dayGanji(TODAY);
    const back = addDays(TODAY, -60);
    db.rowsOf("night_entries").push(
      { user_id: A, entry_date: back, happiness: 8, moods: [], note: "새 운동화", day_ganji_index: dayGanji(back).index, tomorrow_note: null },
      { user_id: B, entry_date: addDays(TODAY, -1), happiness: 1, moods: [], note: "남의 글", day_ganji_index: g.index },
    );
    const body = await getToday();
    expect(body.lookBack).toEqual({ daysAgo: 60, ganjiKo: g.ko, note: "새 운동화" });
    expect(JSON.stringify(body)).not.toContain("남의 글");
  });

  test("어제가 비었으면 gap=yesterday, 새벽 4시 전이면 carryDate=어제(그때는 gap 없음), 밤에 기록이 있으면 운세를 접는다", async () => {
    await saveProfile();
    db.rowsOf("night_entries").push({ user_id: A, entry_date: "2026-11-30", happiness: 6, moods: [], day_ganji_index: dayGanji("2026-11-30").index });
    const noon = await getToday();
    expect(noon).toMatchObject({ gap: { kind: "yesterday", date: YESTERDAY }, carryDate: null, fortuneDefaultOpen: true });

    vi.setSystemTime(new Date("2026-12-01T16:30:00Z")); // 12월 2일 01:30 KST
    tokenA = issueToken(A).token; // 시계를 되돌렸으니 토큰도 그 시각에 낸 것으로 (앞날에 발급된 토큰은 거절된다)
    const dawn = await getToday();
    expect(dawn).toMatchObject({ today: TODAY, carryDate: YESTERDAY, gap: null, fortuneDefaultOpen: false });
  });
});

describe("vote · fortune-status", () => {
  const post = (body: unknown, token = tokenA) => vote.POST(req("/api/toss/vote", { method: "POST", token, body }));
  const feedback = (userId: string) => db.rowsOf("night_fortune_feedback").filter((r) => r.user_id === userId);

  test("vote: 저장 · 바꾸기 · 취소. 다른 사용자의 투표는 그대로", async () => {
    db.rowsOf("night_fortune_feedback").push({ user_id: B, fortune_date: TODAY, vote: 1 });
    expect((await post({ date: TODAY, vote: -1, reason: "obvious" })).status).toBe(200);
    expect(feedback(A)).toEqual([{ user_id: A, fortune_date: TODAY, vote: -1, reason: "obvious" }]);
    await post({ date: TODAY, vote: 1 });
    expect(feedback(A)).toEqual([{ user_id: A, fortune_date: TODAY, vote: 1, reason: null }]);
    await post({ date: TODAY, vote: 0 });
    expect(feedback(A)).toEqual([]);
    expect(feedback(B)).toHaveLength(1);
    expect(unscopedOps(db.ops, A)).toEqual([]);
  });

  test("vote: 목록 밖의 이유는 버린다(null), 이유를 안 보내면 건드리지 않는다", async () => {
    await post({ date: TODAY, vote: -1, reason: "content" });
    await post({ date: TODAY, vote: -1 });
    expect(feedback(A)[0]).toMatchObject({ vote: -1, reason: "content" });
    await post({ date: TODAY, vote: -1, reason: "<b>" });
    expect(feedback(A)[0]).toMatchObject({ vote: -1, reason: null });
  });

  test.each([[{ date: "12/02", vote: 1 }], [{ date: TODAY, vote: 2 }], [{ date: TODAY, vote: "1" }], [{ vote: 1 }], [{ date: TODAY }]])("vote: 잘못된 값 %j → 400", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(db.rowsOf("night_fortune_feedback")).toHaveLength(0);
  });

  test("fortune-status: 내 캐시가 그 지문으로 생겼을 때만 ready. 모델은 부르지 않는다", async () => {
    const fp = "a".repeat(24);
    const ask = async (q: string, token = tokenA) => (await (await fortuneStatus.GET(req(`/api/toss/fortune-status${q}`, { token }))).json()) as { status: string };
    expect(await ask(`?date=${TODAY}&fingerprint=${fp}`)).toEqual({ status: "pending" });
    db.rowsOf("night_fortunes").push({ id: "f1", user_id: A, fortune_date: TODAY, profile_fingerprint: fp, content: { headline: "h" } });
    expect(await ask(`?date=${TODAY}&fingerprint=${fp}`)).toEqual({ status: "ready" });
    // 다른 지문 · 다른 날 · 다른 사용자 · 잘못된 값
    expect(await ask(`?date=${TODAY}&fingerprint=${"b".repeat(24)}`)).toEqual({ status: "pending" });
    expect(await ask(`?date=${YESTERDAY}&fingerprint=${fp}`)).toEqual({ status: "pending" });
    expect(await ask(`?date=${TODAY}&fingerprint=${fp}`, tokenB)).toEqual({ status: "pending" });
    expect(await ask(`?date=nope&fingerprint=${fp}`)).toEqual({ status: "pending" });
    expect(await ask(`?date=${TODAY}&fingerprint=XYZ`)).toEqual({ status: "pending" });
    expect(await ask("")).toEqual({ status: "pending" });
    // API 장애 템플릿은 재시도 시각 전까지만 ready
    db.rowsOf("night_fortunes")[0]!.content = { transient: "api", retryAfter: new Date(NOON.getTime() - 1000).toISOString() };
    expect(await ask(`?date=${TODAY}&fingerprint=${fp}`)).toEqual({ status: "pending" });
    expect(getTodayFortune).not.toHaveBeenCalled();
  });
});

describe("account 삭제", () => {
  const TABLES = [...USER_DELETABLE_TABLES, "night_fortunes"];
  function seedBoth() {
    for (const u of [A, B]) {
      db.rowsOf("night_entries").push({ user_id: u, entry_date: TODAY, happiness: 5, moods: [] }, { user_id: u, entry_date: YESTERDAY, happiness: 6, moods: [] });
      db.rowsOf("night_fortune_feedback").push({ user_id: u, fortune_date: TODAY, vote: 1 });
      db.rowsOf("night_notification_settings").push({ user_id: u, enabled: false });
      db.rowsOf("night_saju_profiles").push({ user_id: u, name: "손님", engine_version: ENGINE_VERSION });
      db.rowsOf("night_profiles").push({ user_id: u, display_name: "손님" });
      db.rowsOf("night_fortunes").push({ id: `f-${u}`, user_id: u, fortune_date: TODAY, content: {} });
    }
  }
  const count = (userId: string) => Object.fromEntries(TABLES.map((t) => [t, db.rowsOf(t).filter((r) => r.user_id === userId).length]));

  test("내 행(자식 → 부모) → 운세 캐시 → 계정 순서로 지우고, 다른 사용자의 행은 하나도 건드리지 않는다", async () => {
    seedBoth();
    const othersBefore = count(B);
    db.ops.length = 0;
    const res = await account.DELETE(req("/api/toss/account", { method: "DELETE" }));
    expect(res.status).toBe(204);

    expect(Object.values(count(A)).every((n) => n === 0)).toBe(true);
    expect(count(B)).toEqual(othersBefore);
    expect(db.users.map((u) => u.id)).toEqual([B]);
    // night_toss_users는 계정 삭제에 딸려 지워진다(FK cascade) — 창구가 직접 지우지 않는다
    expect(db.rowsOf("night_toss_users")).toEqual([{ toss_key: "dev:b", user_id: B }]);
    expect(db.authLog).toEqual([`deleteUser ${A}`]);

    const deletes = db.ops.filter((o) => o.op === "delete");
    expect(deletes.map((o) => o.table)).toEqual([...USER_DELETABLE_TABLES, "night_fortunes"]);
    for (const d of deletes) expect(d.filters).toEqual([["user_id", A]]);
    expect(unscopedOps(db.ops, A)).toEqual([]);
  });

  test("지운 뒤에는 같은 토큰이 더 통하지 않는다(401). 다른 사용자의 토큰은 그대로 통한다", async () => {
    seedBoth();
    await account.DELETE(req("/api/toss/account", { method: "DELETE" }));
    expect((await today.GET(req("/api/toss/today"))).status).toBe(401);
    expect((await account.DELETE(req("/api/toss/account", { method: "DELETE" }))).status).toBe(401);
    expect((await entry.GET(req(`/api/toss/entry?date=${TODAY}`, { token: tokenB }))).status).toBe(200);
    expect(count(B).night_entries).toBe(2);
  });

  test("행 삭제가 실패하면 계정을 지우지 않는다(500) — 기록이 남은 채 계정만 사라지는 일이 없게", async () => {
    seedBoth();
    db.state.failOn = { table: "night_saju_profiles", op: "delete" };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await account.DELETE(req("/api/toss/account", { method: "DELETE" }));
    expect(res.status).toBe(500);
    expect(db.authLog).toHaveLength(0);
    expect(db.users.map((u) => u.id)).toEqual([A, B]);
    expect(db.rowsOf("night_toss_users")).toHaveLength(2);
    spy.mockRestore();
  });
});
