// 가짜 서버 (VITE_API_MOCK=1일 때만 묶인다). 메모리 안의 자료로 약속(contract.ts)의 모든 창구를 흉내 낸다.
// 새로 고치면 처음 상태로 돌아간다. 시작 상태는 주소의 ?mock= 값으로 고른다:
//   new      처음 온 사람(프로필 없음, isNew) — 기본값. 첫 소개 세 장부터
//   (그 밖의 값은 첫 소개를 이미 본 기기로 시작한다 — 기기에 고지 표시가 없을 때만 done을 적는다)
//   ready    프로필과 운세가 있고 오늘 기록은 아직 없음 (어제 기록 + 어젯밤 쪽지 있음)
//   written  오늘 기록까지 있음
//   empty    프로필과 운세는 있고 기록은 하나도 없음 (나 탭의 "첫 기록" 카드)
//   many     기록 50개(지난 60일, 엿새에 하루 비움) + 운세 점수 · 맞아요/아니에요 — 나 탭의 물음 인장 · 통계가 다 열린다
//   gap      어제가 비어 있음 (그저께까지만 기록)
//   long     여드레 넘게 비움 ("오랜만이에요")
//   pending  프로필은 있고 운세는 만드는 중 → 몇 초 뒤 ready
//   expired  첫 호출이 401 → 세션을 다시 열고 재시도하는 길
//   error    세션 말고는 전부 500
// 검증·계산은 apps/diary의 순수 함수를 그대로 쓴다(서버도 같은 것을 쓴다) — 운세 글만 fixtures/fortune.json의 틀 글이다.
import type {
  EntryGetResponse,
  EntrySaveRequest,
  EntrySaveResponse,
  EntryView,
  FortuneState,
  FortuneStatusResponse,
  MeResponse,
  ProfileRequest,
  ProfileView,
  SessionResponse,
  TodayResponse,
  TossError,
  VoteRequest,
} from "@/lib/toss/contract";
import { characterOf, characterOfGanji } from "@/lib/character";
import type { EntryRow, SajuProfileRow } from "@/lib/db";
import { validateEntry, validateEntryDate } from "@/lib/entry";
import type { FortuneContent } from "@/lib/fortune/types";
import { gapNotice } from "@/lib/gap";
import { dayGanji } from "@/lib/ganji";
import { computeProfile, validateProfile, COMPUTE_ERROR } from "@/lib/profile";
import { addDays, formatKoreanDate, hourKST, todayKST } from "@/lib/time";
import { fortuneScoresFrom, meQueryOf, meViewOf } from "@/lib/toss/me-view";
import { nightCarryDate, resolveWriteDate } from "@/lib/writeNav";
import fixture from "../fixtures/fortune.json";
import type { Method, RawResponse, Transport } from "./client";

type Scenario = "new" | "ready" | "written" | "empty" | "many" | "gap" | "long" | "pending" | "expired" | "error";
const SCENARIOS: readonly Scenario[] = ["new", "ready", "written", "empty", "many", "gap", "long", "pending", "expired", "error"];

function scenarioOf(): Scenario {
  try {
    const v = new URLSearchParams(window.location.search).get("mock");
    return (SCENARIOS as readonly string[]).includes(v ?? "") ? (v as Scenario) : "new";
  } catch {
    return "new";
  }
}

/** 운세가 "만드는 중"에서 "다 됨"으로 바뀌기까지 */
const FORTUNE_MS = 6000;
const FINGERPRINT = "0123456789abcdef01234567";
const TOKEN = "mock-token";

const scenario = scenarioOf();
const db = {
  profile: null as ProfileView | null,
  entries: new Map<string, EntryView>(),
  vote: null as 1 | -1 | null,
  /** 지난 날의 운세 점수(10점)와 맞아요/아니에요 — many 시나리오만 채운다. 나 탭의 "예상은 맞았을까?" · "운세에 답한 날"에 쓴다 */
  pastScores: new Map<string, number>(),
  pastVotes: new Map<string, 1 | -1>(),
  /** 이 시각이 지나면 운세가 ready. null이면 아직 시작도 안 함(프로필 없음) */
  fortuneReadyAt: null as number | null,
  isNew: false,
  /** expired 시나리오: 첫 인증 호출 한 번만 401 */
  rejectOnce: scenario === "expired",
  sessions: 0,
};

const strip = (label: string) => label.replace(/\s*\S+요일$/, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (json: unknown, status = 200): RawResponse => ({ status, json });
const fail = (status: number, error: string, field?: string): RawResponse => ({ status, json: { error, ...(field ? { field } : {}) } satisfies TossError });

function buildProfile(req: ProfileRequest): { ok: true; view: ProfileView } | { ok: false; error: string; field?: string } {
  const noTime = req.birthHour === undefined || req.birthHour === null || req.birthHour === "";
  const checked = validateProfile({ ...req, name: (typeof req.name === "string" && req.name.trim()) || "손님", timeUnknown: noTime });
  if (!checked.ok) return { ok: false, error: checked.error, field: checked.field };
  const computed = computeProfile(checked.value);
  if (!computed.ok) return { ok: false, error: COMPUTE_ERROR, field: "date" };
  const v = checked.value;
  const me = characterOf(computed.value.pillars);
  const day = computed.value.pillars.day;
  return {
    ok: true,
    view: {
      name: v.name,
      dayGanjiKo: day.ko,
      dayGanjiHanja: `${day.stem}${day.branch}`,
      cardSrc: me.cardSrc,
      faceSrc: me.faceSrc,
      characterSrc: me.characterSrc,
      birth: { gender: v.gender, calendar: v.calendar, isLeapMonth: v.isLeapMonth, birthYear: v.birthYear, birthMonth: v.birthMonth, birthDay: v.birthDay, birthHour: v.birthHour, birthMinute: v.birthMinute, city: v.city },
    },
  };
}

function seed(): void {
  const today = todayKST();
  if (scenario === "new") {
    db.isNew = true;
    return;
  }
  // 이미 쓰던 사람의 시작 상태: 첫 소개(AI 고지)를 본 기기. 기기에 표시가 이미 있으면(pending 포함) 그대로 둔다 — "생년월일은 있는데 고지 표시가 없는 기기"를 시험할 수 있게
  try {
    if (window.localStorage.getItem("saju-toss-ai-notice") === null) window.localStorage.setItem("saju-toss-ai-notice", "done");
  } catch {
    /* 저장소 없음 */
  }
  const p = buildProfile({ gender: "female", calendar: "solar", birthYear: 1995, birthMonth: 3, birthDay: 15, birthHour: 10, birthMinute: 30, city: "seoul" });
  if (p.ok) db.profile = p.view;
  db.fortuneReadyAt = scenario === "pending" ? Date.now() + FORTUNE_MS : 0;
  const put = (offset: number, e: Omit<EntryView, "date">) => {
    const date = addDays(today, offset);
    db.entries.set(date, { date, ...e });
  };
  if (scenario === "empty") return;
  if (scenario === "many") {
    // 지어낸 60일: 엿새에 하루는 비우고, 행복도 2~10이 고루 나오게. 글은 전부 지어낸 것이다
    const notes = ["점심을 천천히 먹었다", "일이 몰려서 정신없었다", "저녁에 오래 걸었다", "별일 없이 지나간 하루", "미뤄 둔 연락을 했다", "늦잠을 잤다. 그래도 괜찮았다"];
    for (let i = 1; i <= 60; i++) {
      if (i % 4 !== 0) db.pastScores.set(addDays(today, -i), 3 + ((i * 5) % 7));
      if (i % 3 === 0) db.pastVotes.set(addDays(today, -i), i % 9 === 0 ? -1 : 1);
      if (i % 6 === 4) continue;
      const h = i % 11 === 0 ? 2 : 3 + ((i * 7 + (i % 5) * 3) % 8);
      put(-i, {
        happiness: h,
        moods: h >= 8 ? (i % 2 ? ["기쁨", "뿌듯함"] : ["평온", "감사함"]) : h >= 5 ? (i % 2 ? ["무난함"] : ["바쁨", "든든함"]) : i % 2 ? ["피곤함", "답답함"] : ["걱정됨"],
        note: i % 3 === 0 ? null : notes[i % notes.length]!,
        states: i % 4 === 0 ? null : { pace: (1 + (i % 3)) as 1 | 2 | 3, ...(i % 5 === 0 ? { money: 3 as const, tags: ["treat"] } : {}), ...(i % 7 === 0 ? { people: 3 as const, tags: ["fight"] } : {}) },
        tomorrowNote: i === 1 ? "내일은 일찍 자자. 물도 많이 마시고" : null,
      });
    }
    return;
  }
  if (scenario === "long") {
    put(-12, { happiness: 6, moods: ["무난함"], note: "오래전 기록", states: null, tomorrowNote: null });
    put(-13, { happiness: 7, moods: ["기쁨"], note: null, states: null, tomorrowNote: null });
    return;
  }
  put(-3, { happiness: 5, moods: ["무덤덤"], note: null, states: { pace: 2 }, tomorrowNote: null });
  put(-2, { happiness: 8, moods: ["뿌듯함", "감사함"], note: "미뤄 둔 일을 끝냈다", states: { pace: 3, duty: 3 }, tomorrowNote: null });
  if (scenario === "gap") return;
  put(-1, { happiness: 7, moods: ["편안함"], note: "저녁 산책이 좋았다", states: null, tomorrowNote: "내일은 일찍 자자. 물도 많이 마시고" });
  if (scenario === "written") put(0, { happiness: 8, moods: ["기쁨", "여유로움", "피곤함"], note: "친구와 오랜만에 통화했다. 별일 없이 좋은 하루", states: { pace: 2, people: 3 }, tomorrowNote: null });
}
seed();

/** 그날 일진으로 쓴 기록 수, 만난 카드 수, 연속 기록 */
function newsOf(today: string): TodayResponse["news"] {
  const dates = [...db.entries.keys()];
  const idx = (d: string) => dayGanji(d).index;
  const todayIdx = idx(today);
  let streak = 0;
  // 오늘 기록이 아직 없으면 어제부터 센다
  let cursor = db.entries.has(today) ? today : addDays(today, -1);
  while (db.entries.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return { sameGanjiTimes: dates.filter((d) => idx(d) === todayIdx).length, metCards: new Set(dates.map(idx)).size, streak };
}

function fortuneOf(today: string): FortuneState | null {
  if (!db.profile || db.fortuneReadyAt === null) return null;
  if (Date.now() < db.fortuneReadyAt) return { status: "pending", fingerprint: FINGERPRINT };
  const g = dayGanji(today);
  const content = { ...(fixture.fortune as unknown as FortuneContent), date: today, dayGanjiKo: g.ko, dayGanjiHanja: g.hanja };
  return { status: "ready", content, vote: db.vote };
}

function todayResponse(): TodayResponse {
  const today = todayKST();
  const hour = hourKST();
  const g = dayGanji(today);
  const yesterday = addDays(today, -1);
  const carry = db.profile ? nightCarryDate(today, hour, db.entries.has(yesterday)) : null;
  const night = hour >= 18 || hour < 5;
  return {
    today,
    dateLabel: formatKoreanDate(today),
    ganji: { ko: g.ko, hanja: g.hanja, faceSrc: characterOfGanji(g.ko).faceSrc },
    profile: db.profile,
    fortuneVersion: fixture.version,
    fortune: fortuneOf(today),
    fortuneDefaultOpen: !night || db.entries.size === 0,
    recall: null,
    entry: db.entries.get(today) ?? null,
    carryDate: carry,
    yesterdayNote: db.entries.get(yesterday)?.tomorrowNote ?? null,
    gap: gapNotice([...db.entries.keys()], today, Boolean(carry)),
    news: newsOf(today),
  };
}

// ---------- 나 ----------
/** 저장된 생년월일로 네 기둥을 다시 세운다 (서버의 night_saju_profiles 행 자리) */
function profileRow(view: ProfileView): SajuProfileRow | null {
  const b = view.birth;
  const checked = validateProfile({ ...b, name: view.name, timeUnknown: b.birthHour === null });
  if (!checked.ok) return null;
  const computed = computeProfile(checked.value);
  if (!computed.ok) return null;
  return {
    id: "mock-profile",
    name: view.name,
    gender: b.gender,
    calendar: b.calendar,
    is_leap_month: b.isLeapMonth,
    birth_year: b.birthYear,
    birth_month: b.birthMonth,
    birth_day: b.birthDay,
    birth_hour: b.birthHour,
    birth_minute: b.birthMinute,
    city: b.city,
    pillars: computed.value.pillars,
    engine_version: computed.value.engineVersion,
  };
}

/** 기록을 서버의 night_entries 행 모양으로 (최근 것부터) */
function entryRows(): EntryRow[] {
  return [...db.entries.values()]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((e) => {
      const g = dayGanji(e.date);
      return { id: e.date, entry_date: e.date, happiness: e.happiness, moods: e.moods, note: e.note, day_ganji_index: g.index, day_stem: g.stemKo, day_branch: g.branchKo, promise: null, areas: null, tomorrow_note: e.tomorrowNote, states: e.states };
    });
}

/** GET /me — 서버(lib/toss/me.ts)와 같은 순수 함수(me-view.ts)로 계산한다 */
function meResponse(params: URLSearchParams): MeResponse {
  const today = todayKST();
  const row = db.profile ? profileRow(db.profile) : null;
  if (!db.profile || !row) return { today, profile: null, me: null };
  const query = meQueryOf({ m: params.get("m"), d: params.get("d"), saved: params.get("saved") }, today);
  const rows = entryRows();
  const from = fortuneScoresFrom(today);
  const votes = new Map(db.pastVotes);
  if (db.vote !== null) votes.set(today, db.vote);
  return {
    today,
    profile: db.profile,
    me: meViewOf({
      today,
      ...query,
      profile: row,
      all: rows,
      fortuneScores: [...db.pastScores].filter(([d]) => d >= from).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([fortune_date, score]) => ({ fortune_date, score })),
      monthEntries: rows.filter((e) => e.entry_date.startsWith(query.calYm)).reverse(),
      savedEntry: query.savedDate ? (rows.find((e) => e.entry_date === query.savedDate) ?? null) : null,
      recent: query.savedDate ? rows.slice(0, 8) : [],
      votes: [...votes].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([fortune_date, vote]) => ({ fortune_date, vote })),
      recordRows: rows.slice(0, 400),
    }),
  };
}

function entryGet(requested: string | null): EntryGetResponse {
  const today = todayKST();
  const resolved = resolveWriteDate(requested, today);
  let date = resolved.date;
  let carried = false;
  if (!requested) {
    const carry = nightCarryDate(today, hourKST(), db.entries.has(addDays(today, -1)));
    if (carry) {
      date = carry;
      carried = true;
    }
  }
  return {
    date,
    dateLabel: strip(formatKoreanDate(date)),
    ganjiKo: dayGanji(date).ko,
    when: date === today ? "today" : carried ? "last_night" : "past",
    entry: db.entries.get(date) ?? null,
    prevDate: addDays(date, -1),
    nextDate: date < today ? addDays(date, 1) : null,
  };
}

function entrySave(req: EntrySaveRequest): RawResponse {
  const checked = validateEntry({ entryDate: req.entryDate, happiness: req.happiness, moods: req.moods, note: req.note, states: req.states ?? {}, tomorrowNote: req.tomorrowNote });
  if (!checked.ok) return fail(400, checked.error);
  const v = checked.value;
  const g = dayGanji(v.entryDate);
  const before = [...db.entries.keys()].filter((d) => d !== v.entryDate && dayGanji(d).index === g.index).length;
  const entry: EntryView = { date: v.entryDate, happiness: v.happiness, moods: [...v.moods], note: v.note, states: v.states ?? null, tomorrowNote: v.tomorrowNote ?? null };
  db.entries.set(entry.date, entry);
  return ok({ entry, ganjiKo: g.ko, sameGanjiTimes: before + 1, firstMeet: before === 0, total: db.entries.size } satisfies EntrySaveResponse);
}

async function handle(method: Method, path: string, body: unknown, token: string | null): Promise<RawResponse> {
  const q = path.indexOf("?");
  const route = q < 0 ? path : path.slice(0, q);
  const params = new URLSearchParams(q < 0 ? "" : path.slice(q + 1));
  const key = `${method} ${route}`;

  if (key === "POST /session") {
    db.sessions += 1;
    const isNew = db.isNew && db.sessions === 1;
    return ok({ token: `${TOKEN}-${db.sessions}`, expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(), hasProfile: Boolean(db.profile), isNew } satisfies SessionResponse);
  }
  if (!token || !token.startsWith(TOKEN)) return fail(401, "다시 로그인해 주세요.");
  if (db.rejectOnce) {
    db.rejectOnce = false;
    return fail(401, "세션이 만료됐어요.");
  }
  if (scenario === "error") return fail(500, "서버에서 문제가 생겼어요. (목)");

  switch (key) {
    case "GET /today":
      return ok(todayResponse());
    case "GET /fortune-status": {
      const ready = db.fortuneReadyAt !== null && Date.now() >= db.fortuneReadyAt && params.get("fingerprint") === FINGERPRINT;
      return ok({ status: ready ? "ready" : "pending" } satisfies FortuneStatusResponse);
    }
    case "POST /vote": {
      const v = body as VoteRequest;
      db.vote = v.vote === 0 ? null : v.vote;
      return ok({ ok: true });
    }
    case "GET /me":
      return ok(meResponse(params));
    case "GET /entry":
      return ok(entryGet(params.get("date")));
    case "PUT /entry":
      return entrySave(body as EntrySaveRequest);
    case "DELETE /entry": {
      const checked = validateEntryDate(params.get("date"));
      if (!checked.ok) return fail(400, checked.error);
      if (!db.entries.delete(checked.value)) return fail(404, "그 날짜의 기록이 없어요.");
      return ok(null, 204);
    }
    case "GET /profile":
      return db.profile ? ok(db.profile) : fail(404, "아직 생년월일이 없어요.");
    case "PUT /profile": {
      const built = buildProfile(body as ProfileRequest);
      if (!built.ok) return fail(400, built.error, built.field);
      db.profile = built.view;
      // 생년월일이 바뀌면 운세를 다시 만든다 — 처음엔 pending, 몇 초 뒤 ready
      db.fortuneReadyAt = Date.now() + FORTUNE_MS;
      db.vote = null;
      return ok(built.view);
    }
    case "DELETE /account":
      db.profile = null;
      db.entries.clear();
      db.vote = null;
      db.fortuneReadyAt = null;
      return ok(null, 204);
    default:
      return fail(404, `없는 창구예요: ${key}`);
  }
}

export const mockTransport: Transport = async (method, path, body, token) => {
  await sleep(120 + Math.random() * 180);
  // 실제 네트워크처럼 JSON을 한 번 거친다 — 화면이 목의 객체를 직접 쥐고 바꾸는 일이 없게
  const res = await handle(method, path, body === undefined ? undefined : JSON.parse(JSON.stringify(body)), token);
  const out: RawResponse = { status: res.status, json: res.json === null || res.json === undefined ? null : JSON.parse(JSON.stringify(res.json)) };
  if (import.meta.env.DEV) console.debug("[mock]", method, path, out.status);
  return out;
};
