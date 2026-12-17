// 오늘의 작은 약속 (톤 v3.2): 저장 액션이 promise·promise_text를 받아 저장하는지, 컬럼이 아직 없을 때 약속 없이 다시 저장하는지,
// 쓰기 화면이 운세 do 문장을 캐시에서만 읽고 계산을 유발하지 않는지
import { beforeEach, describe, expect, test, vi } from "vitest";

// --- 가짜 Supabase ---------------------------------------------------------
type Op = { table: string; op: string; row?: Record<string, unknown>; cols?: string; filters?: [string, unknown][] };
const ops: Op[] = [];
/** night_entries upsert가 처음에 돌려줄 오류 (컬럼 없음 시뮬레이션). null이면 성공 */
let firstUpsertError: { code?: string; message: string } | null = null;
/** 위 오류를 몇 번 돌려줄지. 2 = 0005(영역)도 0003(약속)도 없는 DB */
let upsertErrorTimes = 1;
/** night_fortunes 캐시 행 */
let fortuneRow: { content: unknown } | null = null;
const fakeUser = { id: "user-1", is_anonymous: true, email: undefined };

function fakeSupabase() {
  return {
    from(table: string) {
      return {
        upsert(row: Record<string, unknown>) {
          const nth = ops.filter((o) => o.table === table && o.op === "upsert").length;
          ops.push({ table, op: "upsert", row });
          if (nth < upsertErrorTimes && firstUpsertError) return Promise.resolve({ error: firstUpsertError });
          return Promise.resolve({ error: null });
        },
        insert(row: Record<string, unknown>) {
          ops.push({ table, op: "insert", row });
          return Promise.resolve({ error: null });
        },
        update(row: Record<string, unknown>) {
          ops.push({ table, op: "update", row });
          return { eq: () => Promise.resolve({ error: null }) };
        },
        select(cols: string) {
          const entry: Op = { table, op: "select", cols, filters: [] };
          ops.push(entry);
          const chain = {
            eq(col: string, val: unknown) {
              entry.filters!.push([col, val]);
              return chain;
            },
            maybeSingle() {
              return Promise.resolve({ data: table === "night_fortunes" ? fortuneRow : null, error: null });
            },
          };
          return chain;
        },
      };
    },
    auth: { signOut: () => Promise.resolve({ error: null }) },
  };
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({
  getUser: async () => ({ supabase: fakeSupabase(), user: fakeUser }),
  createClient: async () => fakeSupabase(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
// 운세 계산·모델 호출이 끼어들면 안 된다. 불리면 바로 실패
const computeSpy = vi.fn(() => {
  throw new Error("쓰기 화면에서 운세를 계산하면 안 된다");
});
vi.mock("@/lib/fortune", () => ({ getTodayFortune: computeSpy, computeFortune: computeSpy }));
vi.mock("@/lib/fortune/index", () => ({ getTodayFortune: computeSpy, computeFortune: computeSpy }));

import { saveEntryAction } from "@/app/actions";
import { isMissingColumnError, readCachedFortune, saveEntry } from "@/lib/db";
import { dayGanji } from "@/lib/ganji";
import type { SupabaseClient } from "@supabase/supabase-js";

beforeEach(() => {
  ops.length = 0;
  firstUpsertError = null;
  upsertErrorTimes = 1;
  fortuneRow = null;
  computeSpy.mockClear();
});

function form(entries: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) for (const item of Array.isArray(v) ? v : [v]) f.append(k, item);
  return f;
}

const upserts = () => ops.filter((o) => o.table === "night_entries" && o.op === "upsert");

describe("saveEntryAction — 약속 저장", () => {
  test("promise·promise_text를 함께 upsert한다", async () => {
    const f = form({ entryDate: "2026-10-06", happiness: "7", promise: "kept", promise_text: "저녁에 지출과 약속을 다시 확인해요" });
    await expect(saveEntryAction({ error: null }, f)).rejects.toThrow("REDIRECT:/me?d=2026-10-06&saved=2026-10-06");
    expect(upserts()).toHaveLength(1);
    expect(upserts()[0]!.row).toMatchObject({ user_id: "user-1", happiness: 7, promise: "kept", promise_text: "저녁에 지출과 약속을 다시 확인해요" });
  });

  test("약속 필드가 없으면(2026-10-31부터 쓰기 화면에 없다) 약속 열을 건드리지 않는다 — 지난 값이 남는다", async () => {
    const f = form({ entryDate: "2026-10-06", happiness: "5" });
    await expect(saveEntryAction({ error: null }, f)).rejects.toThrow("REDIRECT:");
    expect(upserts()[0]!.row).not.toHaveProperty("promise");
    expect(upserts()[0]!.row).not.toHaveProperty("promise_text");
  });

  test("목록 밖의 값은 거부하고 저장하지 않는다", async () => {
    const f = form({ entryDate: "2026-10-06", happiness: "5", promise: "maybe" });
    const r = await saveEntryAction({ error: null }, f);
    expect(r.error).toMatch(/약속/);
    expect(upserts()).toHaveLength(0);
  });
});

describe("컬럼이 아직 없을 때 (0003_promise.sql 적용 전)", () => {
  test("42703이면 약속 없이 다시 저장한다 — 500이 나지 않는다", async () => {
    firstUpsertError = { code: "42703", message: 'column "promise" of relation "night_entries" does not exist' };
    upsertErrorTimes = 3;   // 0007(상태) → 0005(영역·쪽지) → 0003(약속) 차례로 물러난다
    const f = form({ entryDate: "2026-10-06", happiness: "8", promise: "kept", promise_text: "하나만 골라 끝까지 밀어붙여요" });
    await expect(saveEntryAction({ error: null }, f)).rejects.toThrow("REDIRECT:/me?d=2026-10-06&saved=2026-10-06");
    const u = upserts();
    expect(u).toHaveLength(4);
    expect(u[0]!.row).toHaveProperty("promise", "kept");
    expect(u[0]!.row).toHaveProperty("states");
    expect(u[1]!.row).not.toHaveProperty("states");
    expect(u[1]!.row).toHaveProperty("tomorrow_note");
    expect(u[1]!.row).not.toHaveProperty("areas");   // 2026-11-20 (명세 51): 쓰기 폼이 영역을 안 보낸다 — 안 보냈으면 열을 건드리지 않아 지난 값이 남는다
    expect(u[2]!.row).toHaveProperty("promise", "kept");
    expect(u[2]!.row).not.toHaveProperty("tomorrow_note");
    expect(u[3]!.row).not.toHaveProperty("promise");
    expect(u[3]!.row).not.toHaveProperty("promise_text");
    expect(u[3]!.row).toMatchObject({ happiness: 8, entry_date: "2026-10-06" });
  });

  test("PostgREST 스키마 캐시 오류(PGRST204)도 같은 폴백", async () => {
    firstUpsertError = { code: "PGRST204", message: "Could not find the 'promise' column of 'night_entries' in the schema cache" };
    upsertErrorTimes = 3;
    await saveEntry(
      fakeSupabase() as unknown as SupabaseClient,
      "user-1",
      { entryDate: "2026-10-06", happiness: 6, moods: [], note: null, areas: null, states: null, tomorrowNote: null, promise: "na", promiseText: "x" },
      dayGanji("2026-10-06"),
    );
    expect(upserts()).toHaveLength(4);
    expect(upserts()[3]!.row).not.toHaveProperty("promise");
  });

  test("0005(영역·쪽지)만 없으면 그 열만 빼고 약속은 남긴다", async () => {
    firstUpsertError = { code: "42703", message: 'column "areas" of relation "night_entries" does not exist' };
    upsertErrorTimes = 2;   // 0005가 없으면 그 뒤의 0007도 없다
    await saveEntry(
      fakeSupabase() as unknown as SupabaseClient,
      "user-1",
      { entryDate: "2026-10-06", happiness: 8, moods: [], note: null, areas: { work: 4 }, states: { pace: 3 }, tomorrowNote: "x", promise: "kept", promiseText: "y" },
      dayGanji("2026-10-06"),
    );
    expect(upserts()).toHaveLength(3);
    expect(upserts()[0]!.row).toMatchObject({ areas: { work: 4 }, tomorrow_note: "x", states: { pace: 3 } });
    expect(upserts()[1]!.row).not.toHaveProperty("states");
    expect(upserts()[2]!.row).not.toHaveProperty("areas");
    expect(upserts()[2]!.row).toHaveProperty("promise", "kept");
  });

  test("0007(상태)만 없으면 상태만 빼고 영역·쪽지·약속은 남긴다", async () => {
    firstUpsertError = { code: "PGRST204", message: "Could not find the 'states' column of 'night_entries' in the schema cache" };
    await saveEntry(
      fakeSupabase() as unknown as SupabaseClient,
      "user-1",
      { entryDate: "2026-10-06", happiness: 8, moods: [], note: null, areas: { work: 4 }, states: { money: 3, tags: ["treat"] }, tomorrowNote: "x", promise: "kept", promiseText: "y" },
      dayGanji("2026-10-06"),
    );
    expect(upserts()).toHaveLength(2);
    expect(upserts()[0]!.row).toMatchObject({ states: { money: 3, tags: ["treat"] } });
    expect(upserts()[1]!.row).not.toHaveProperty("states");
    expect(upserts()[1]!.row).toMatchObject({ areas: { work: 4 }, tomorrow_note: "x", promise: "kept" });
  });

  test("다른 오류는 그대로 던진다", async () => {
    firstUpsertError = { code: "23514", message: "check constraint violated" };
    await expect(
      saveEntry(
        fakeSupabase() as unknown as SupabaseClient,
        "user-1",
        { entryDate: "2026-10-06", happiness: 6, moods: [], note: null, areas: null, states: null, tomorrowNote: null, promise: null, promiseText: null },
        dayGanji("2026-10-06"),
      ),
    ).rejects.toThrow("기록 저장");
    expect(upserts()).toHaveLength(1);
  });

  test("isMissingColumnError", () => {
    expect(isMissingColumnError({ code: "42703", message: "" })).toBe(true);
    expect(isMissingColumnError({ code: "PGRST204", message: "" })).toBe(true);
    expect(isMissingColumnError({ message: 'column "promise" does not exist' })).toBe(true);
    expect(isMissingColumnError({ code: "23505", message: "duplicate key" })).toBe(false);
    expect(isMissingColumnError(null)).toBe(false);
  });
});

// 명세 77 (2026-12-17): 일기 창의 일기 — 보냈을 때만 저장, 0009 적용 전이면 적은 일기를 버리지 않고 실패로 돌린다
describe("일기 저장 (명세 77)", () => {
  const input = (diary?: string | null) => ({
    entryDate: "2026-12-17",
    happiness: 7,
    moods: [],
    note: "뿌듯",
    areas: null,
    states: null,
    tomorrowNote: null,
    ...(diary === undefined ? {} : { diary }),
  });

  test("폼의 diary를 함께 저장한다(줄바꿈 · 이모티콘 그대로)", async () => {
    const f = form({ entryDate: "2026-12-17", happiness: "7", note: "뿌듯", diary: "  첫 줄 😆\n둘째 줄  " });
    await expect(saveEntryAction({ error: null }, f)).rejects.toThrow("REDIRECT:");
    expect(upserts()[0]!.row).toMatchObject({ note: "뿌듯", diary: "첫 줄 😆\n둘째 줄" });
  });

  test("diary를 안 보내면(옛 토스 묶음) 일기 열을 건드리지 않는다", async () => {
    const f = form({ entryDate: "2026-12-17", happiness: "7" });
    await expect(saveEntryAction({ error: null }, f)).rejects.toThrow("REDIRECT:");
    expect(upserts()[0]!.row).not.toHaveProperty("diary");
  });

  test("빈 일기를 보내면 지운다(null)", async () => {
    const f = form({ entryDate: "2026-12-17", happiness: "7", diary: "   " });
    await expect(saveEntryAction({ error: null }, f)).rejects.toThrow("REDIRECT:");
    expect(upserts()[0]!.row).toHaveProperty("diary", null);
  });

  test("5,000자를 넘으면 저장하지 않는다", async () => {
    const f = form({ entryDate: "2026-12-17", happiness: "7", diary: "가".repeat(5001) });
    const r = await saveEntryAction({ error: null }, f);
    expect(r.error).toMatch(/일기는 5,000자/);
    expect(upserts()).toHaveLength(0);
  });

  test("0009 적용 전 + 적은 일기가 있으면 버리지 않고 실패로 돌린다", async () => {
    firstUpsertError = { code: "PGRST204", message: "Could not find the 'diary' column of 'night_entries' in the schema cache" };
    await expect(saveEntry(fakeSupabase() as unknown as SupabaseClient, "user-1", input("오늘 일기"), dayGanji("2026-12-17"))).rejects.toThrow("일기 저장");
    expect(upserts()).toHaveLength(1);
  });

  test("0009 적용 전 + 빈 일기면 일기 열만 빼고 저장한다", async () => {
    firstUpsertError = { code: "42703", message: 'column "diary" of relation "night_entries" does not exist' };
    await saveEntry(fakeSupabase() as unknown as SupabaseClient, "user-1", input(null), dayGanji("2026-12-17"));
    expect(upserts()).toHaveLength(2);
    expect(upserts()[0]!.row).toHaveProperty("diary", null);
    expect(upserts()[1]!.row).not.toHaveProperty("diary");
    expect(upserts()[1]!.row).toMatchObject({ note: "뿌듯" });
  });
});

describe("readCachedFortune — 캐시에서만 읽는다", () => {
  test("캐시 행이 있으면 do 문장만 돌려준다. select 한 번, 쓰기 없음, 계산 없음", async () => {
    fortuneRow = { content: { headline: "h", body: "b", do: " 미뤄 둔 말이나 글을 꺼내요. ", dont: "d" } };
    const r = await readCachedFortune(fakeSupabase() as unknown as SupabaseClient, "user-1", "2026-10-06");
    expect(r).toEqual({ doText: "미뤄 둔 말이나 글을 꺼내요." });
    const touched = ops.filter((o) => o.table === "night_fortunes");
    expect(touched).toHaveLength(1);
    expect(touched[0]).toMatchObject({ op: "select", cols: "content", filters: [["user_id", "user-1"], ["fortune_date", "2026-10-06"]] });
    expect(ops.some((o) => o.op === "insert" || o.op === "update" || o.op === "upsert")).toBe(false);
    expect(computeSpy).not.toHaveBeenCalled();
  });

  test("캐시가 없으면 null — 새로 계산하지 않는다", async () => {
    const r = await readCachedFortune(fakeSupabase() as unknown as SupabaseClient, "user-1", "2026-10-06");
    expect(r).toBeNull();
    expect(ops.filter((o) => o.table === "night_fortunes")).toHaveLength(1);
    expect(ops.some((o) => o.op !== "select")).toBe(false);
    expect(computeSpy).not.toHaveBeenCalled();
  });

  test("content에 do가 없거나 비어 있으면 null", async () => {
    fortuneRow = { content: { headline: "h", do: "   " } };
    expect(await readCachedFortune(fakeSupabase() as unknown as SupabaseClient, "user-1", "2026-10-06")).toBeNull();
    fortuneRow = { content: null };
    expect(await readCachedFortune(fakeSupabase() as unknown as SupabaseClient, "user-1", "2026-10-06")).toBeNull();
  });
});
