// POST /api/toss/session + src/lib/toss/identity.ts: devKey 허용 · 거절 조건, 새 사용자 · 기존 사용자, 동시 생성, 토스 교환이 아직 설정 전일 때
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createTossFake } from "./helpers/toss-fake";

const db = createTossFake();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminClient: () => db.client }));

import type { SupabaseClient } from "@supabase/supabase-js";
import { POST } from "@/app/api/toss/session/route";
import type { SessionResponse } from "@/lib/toss/contract";
import { TossHttpError, TossNotConfiguredError } from "@/lib/toss/errors";
import { devAuthAllowed, exchangeAuthCode, isTossUser, resolveTossUser, tossKeyFromSessionRequest } from "@/lib/toss/identity";
import { TOKEN_TTL_SEC, verifyToken } from "@/lib/toss/token";

const admin = db.client as unknown as SupabaseClient;
const ENV_KEYS = ["TOSS_SESSION_SECRET", "TOSS_ALLOWED_ORIGINS", "TOSS_DEV_AUTH", "VERCEL_ENV", "TOSS_MTLS_CERT", "TOSS_MTLS_KEY"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  process.env.TOSS_SESSION_SECRET = "k".repeat(48);
  process.env.TOSS_DEV_AUTH = "1";
  db.reset();
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

const post = (body: unknown) => POST(new Request("https://fate-diary.com/api/toss/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

describe("devKey 허용 조건", () => {
  test("TOSS_DEV_AUTH=1이고 운영이 아닐 때만", () => {
    expect(devAuthAllowed({ TOSS_DEV_AUTH: "1" })).toBe(true);
    expect(devAuthAllowed({ TOSS_DEV_AUTH: "1", VERCEL_ENV: "preview" })).toBe(true);
    expect(devAuthAllowed({ TOSS_DEV_AUTH: "1", VERCEL_ENV: "production" })).toBe(false);
    expect(devAuthAllowed({})).toBe(false);
    expect(devAuthAllowed({ TOSS_DEV_AUTH: "true" })).toBe(false);
    expect(devAuthAllowed({ TOSS_DEV_AUTH: "0" })).toBe(false);
  });

  test("허용되면 식별키 dev:<devKey>로 새 사용자를 만들고 토큰을 준다", async () => {
    const before = Date.now();
    const res = await post({ devKey: "junpyo-1" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as SessionResponse;
    expect(body.isNew).toBe(true);
    expect(body.hasProfile).toBe(false);
    const checked = verifyToken(body.token);
    expect(checked).toMatchObject({ ok: true, userId: "user-1" });
    expect(Date.parse(body.expiresAt)).toBeGreaterThanOrEqual(before + (TOKEN_TTL_SEC - 1) * 1000);
    expect(db.rowsOf("night_toss_users")).toEqual([{ toss_key: "dev:junpyo-1", user_id: "user-1" }]);
    expect(db.rowsOf("night_profiles")).toEqual([{ user_id: "user-1", display_name: "손님" }]);
    expect(db.users).toHaveLength(1);
    expect(db.users[0]!.user_metadata).toEqual({ via: "toss" });
  });

  test("TOSS_DEV_AUTH가 없으면 거절하고 사용자를 만들지 않는다", async () => {
    delete process.env.TOSS_DEV_AUTH;
    const res = await post({ devKey: "junpyo-1" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ field: "devKey" });
    expect(db.users).toHaveLength(0);
    expect(db.ops).toHaveLength(0);
  });

  test("운영(VERCEL_ENV=production)에서는 TOSS_DEV_AUTH=1이어도 거절한다 — authCode를 같이 보내도 넘어가지 않는다", async () => {
    process.env.VERCEL_ENV = "production";
    expect((await post({ devKey: "junpyo-1" })).status).toBe(400);
    expect((await post({ devKey: "junpyo-1", authCode: "valid-looking-code-123" })).status).toBe(400);
    expect(db.users).toHaveLength(0);
    expect(db.ops).toHaveLength(0);
  });

  test.each([["빈 값", ""], ["너무 긺", "a".repeat(65)], ["허용 밖 글자", "a b"], ["허용 밖 글자(따옴표)", "a';--"], ["문자열이 아님", 123], ["객체", { a: 1 }]])("devKey %s → 400", async (_n, devKey) => {
    const res = await post({ devKey });
    expect(res.status).toBe(400);
    expect(db.users).toHaveLength(0);
  });

  test("64자까지는 받는다", async () => {
    expect((await post({ devKey: "a".repeat(64) })).status).toBe(200);
  });
});

describe("새 사용자 · 기존 사용자", () => {
  test("같은 식별키로 다시 열면 같은 사용자, isNew=false. 사용자는 하나뿐", async () => {
    const first = (await (await post({ devKey: "same" })).json()) as SessionResponse;
    const second = (await (await post({ devKey: "same" })).json()) as SessionResponse;
    expect(first.isNew).toBe(true);
    expect(second.isNew).toBe(false);
    expect(verifyToken(second.token)).toMatchObject({ userId: "user-1" });
    expect(db.users).toHaveLength(1);
    expect(db.rowsOf("night_toss_users")).toHaveLength(1);
  });

  test("다른 식별키는 다른 사용자", async () => {
    const a = (await (await post({ devKey: "a" })).json()) as SessionResponse;
    const b = (await (await post({ devKey: "b" })).json()) as SessionResponse;
    const ua = verifyToken(a.token);
    const ub = verifyToken(b.token);
    expect(ua.ok && ub.ok && ua.userId !== ub.userId).toBe(true);
    expect(db.users).toHaveLength(2);
  });

  test("생년월일을 넣은 기존 사용자는 hasProfile=true", async () => {
    await post({ devKey: "same" });
    db.rowsOf("night_saju_profiles").push({ user_id: "user-1", name: "손님", engine_version: (await import("@saju/engine")).ENGINE_VERSION, pillars: {} });
    const again = (await (await post({ devKey: "same" })).json()) as SessionResponse;
    expect(again).toMatchObject({ isNew: false, hasProfile: true });
  });

  test("인증 서버가 이메일 없는 생성을 거절하면 아무에게도 가지 않는 주소로 만든다 — 비밀번호는 주지 않고, 주소에 식별키를 넣지 않는다", async () => {
    await resolveTossUser(admin, "dev:secret-key-xyz");
    expect(db.authLog).toEqual(["createUser no-email", "createUser email"]);
    expect(db.users[0]!.email).toMatch(/^toss-[0-9a-f-]{36}@toss\.fate-diary\.invalid$/);
    expect(db.users[0]!.email).not.toContain("secret-key-xyz");
  });

  test("이메일 없는 생성을 받는 서버라면 그대로 쓴다", async () => {
    db.state.rejectEmailless = false;
    await resolveTossUser(admin, "dev:x");
    expect(db.authLog).toEqual(["createUser no-email"]);
    expect(db.users[0]!.email).toBeUndefined();
  });

  test("isTossUser: 이음 행이 있는 사용자만", async () => {
    const { userId } = await resolveTossUser(admin, "dev:x");
    expect(await isTossUser(admin, userId)).toBe(true);
    expect(await isTossUser(admin, "someone-else")).toBe(false);
    expect(await isTossUser(admin, "")).toBe(false);
  });
});

describe("동시에 두 번 불려도 사용자는 하나", () => {
  test("같은 식별키로 동시에 둘: 같은 사용자를 돌려주고, 진 쪽이 만든 사용자는 지운다", async () => {
    const [a, b] = await Promise.all([resolveTossUser(admin, "dev:race"), resolveTossUser(admin, "dev:race")]);
    expect(a.userId).toBe(b.userId);
    expect([a.isNew, b.isNew].sort()).toEqual([false, true]);
    expect(db.users.map((u) => u.id)).toEqual([a.userId]);
    expect(db.rowsOf("night_toss_users")).toEqual([{ toss_key: "dev:race", user_id: a.userId }]);
    expect(db.authLog.filter((l) => l.startsWith("deleteUser"))).toHaveLength(1);
    // 진 쪽은 night_profiles 행을 만들지 않는다
    expect(db.rowsOf("night_profiles")).toEqual([{ user_id: a.userId, display_name: "손님" }]);
  });

  test("창구로 동시에 다섯 번 열어도 사용자는 하나", async () => {
    const bodies = await Promise.all(Array.from({ length: 5 }, async () => (await (await post({ devKey: "race" })).json()) as SessionResponse));
    const ids = bodies.map((b) => { const c = verifyToken(b.token); return c.ok ? c.userId : null; });
    expect(new Set(ids).size).toBe(1);
    expect(bodies.filter((b) => b.isNew)).toHaveLength(1);
    expect(db.users).toHaveLength(1);
    expect(db.rowsOf("night_toss_users")).toHaveLength(1);
  });

  test("이음 행을 못 넣으면(충돌이 아닌 오류) 만든 사용자를 지우고 던진다", async () => {
    db.state.failOn = { table: "night_toss_users", op: "insert", error: { code: "42P01", message: "relation does not exist" } };
    await expect(resolveTossUser(admin, "dev:x")).rejects.toThrow("토스 사용자 잇기");
    expect(db.users).toHaveLength(0);
    expect(db.rowsOf("night_profiles")).toHaveLength(0);
  });
});

describe("authCode", () => {
  // 2026-12-03: 교환이 구현돼 '아직 구현 전' 오류는 없어졌다. 값이 있어도 PEM이 아니면 토스 서버에 가지 않고 '아직 설정 전'이다 (교환 자체는 toss-exchange.test.ts)
  test("인증서 환경변수가 없거나 PEM이 아니면 exchangeAuthCode는 '아직 설정 전' 오류 — 토스 서버에 가지 않는다", async () => {
    const send = vi.fn();
    await expect(exchangeAuthCode("some-auth-code", { send })).rejects.toBeInstanceOf(TossNotConfiguredError);
    process.env.TOSS_MTLS_CERT = "cert";
    await expect(exchangeAuthCode("some-auth-code", { send })).rejects.toBeInstanceOf(TossNotConfiguredError);
    process.env.TOSS_MTLS_KEY = "key";
    await expect(exchangeAuthCode("some-auth-code", { send })).rejects.toBeInstanceOf(TossNotConfiguredError);
    expect(send).not.toHaveBeenCalled();
  });

  test("창구: 설정 전이면 500 + 일반 문구, 사용자를 만들지 않는다", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ authCode: "valid-looking-code-123" });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/MTLS|mTLS|환경변수/);
    expect(db.users).toHaveLength(0);
    expect(db.ops).toHaveLength(0);
    spy.mockRestore();
  });

  test.each([["없음", undefined], ["빈 값", ""], ["너무 짧음", "abc"], ["너무 긺", "a".repeat(513)], ["공백", "abc def ghi"], ["줄바꿈", "abcdefgh\nijk"], ["한글", "가나다라마바사아자"], ["문자열이 아님", 12345678]])("형식 · 길이 밖(%s) → 400, 토스 서버에 가지 않는다", async (_n, authCode) => {
    const exchange = vi.fn(async () => "toss-key");
    await expect(tossKeyFromSessionRequest({ authCode } as never, { exchange })).rejects.toMatchObject({ status: 400, field: "authCode" });
    expect(exchange).not.toHaveBeenCalled();
    expect((await post({ authCode })).status).toBe(400);
  });

  test("devKey도 authCode도 없으면 400", async () => {
    const res = await post({});
    expect(res.status).toBe(400);
    expect(db.users).toHaveLength(0);
  });

  test("교환이 준 식별키를 그대로 쓴다. 빈 값이면 던지고, dev: 머리는 개발용 자리와 겹치지 않게 바꾼다", async () => {
    expect(await tossKeyFromSessionRequest({ authCode: "valid-looking-code-123" }, { exchange: async () => "toss-key-1" })).toBe("toss-key-1");
    await expect(tossKeyFromSessionRequest({ authCode: "valid-looking-code-123" }, { exchange: async () => "" })).rejects.not.toBeInstanceOf(TossHttpError);
    expect(await tossKeyFromSessionRequest({ authCode: "valid-looking-code-123" }, { exchange: async () => "dev:junpyo-1" })).toBe("toss:dev:junpyo-1");
  });
});

describe("닫힌 쪽으로", () => {
  test("TOSS_SESSION_SECRET가 없으면 500이고 사용자를 만들지 않는다", async () => {
    delete process.env.TOSS_SESSION_SECRET;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ devKey: "junpyo-1" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/SECRET/);
    expect(db.users).toHaveLength(0);
    expect(db.ops).toHaveLength(0);
    spy.mockRestore();
  });

  test("본문이 JSON 객체가 아니면 400", async () => {
    const res = await POST(new Request("https://fate-diary.com/api/toss/session", { method: "POST", body: "devKey=a" }));
    expect(res.status).toBe(400);
    expect(db.users).toHaveLength(0);
  });
});
