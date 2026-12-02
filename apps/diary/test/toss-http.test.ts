// 앱인토스 창구 공통 (src/lib/toss/http.ts): CORS 판정, OPTIONS 답, 인증 없는 요청 401, 본문 읽기, 내부 오류 문구 감추기
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createTossFake } from "./helpers/toss-fake";

const db = createTossFake();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminClient: () => db.client }));
const getTodayFortune = vi.fn(async (_req: unknown) => ({}));
vi.mock("@/lib/fortune", async (orig) => ({ ...(await orig<Record<string, unknown>>()), getTodayFortune: (req: unknown) => getTodayFortune(req) }));
vi.mock("next/server", () => ({ after: vi.fn() }));

import * as account from "@/app/api/toss/account/route";
import * as entry from "@/app/api/toss/entry/route";
import * as fortuneStatus from "@/app/api/toss/fortune-status/route";
import * as profile from "@/app/api/toss/profile/route";
import * as session from "@/app/api/toss/session/route";
import * as today from "@/app/api/toss/today/route";
import * as vote from "@/app/api/toss/vote/route";
import { MAX_BODY_BYTES, allowedOrigin, bearerToken } from "@/lib/toss/http";
import { TOKEN_TTL_SEC, issueToken } from "@/lib/toss/token";

const SECRET = "k".repeat(48);
const MINI = "https://sajucow.apps.tossmini.com";
const MINI_PRIVATE = "https://sajucow.private-apps.tossmini.com";
const ENV_KEYS = ["TOSS_SESSION_SECRET", "TOSS_ALLOWED_ORIGINS", "TOSS_DEV_AUTH", "VERCEL_ENV", "TOSS_MTLS_CERT", "TOSS_MTLS_KEY"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  process.env.TOSS_SESSION_SECRET = SECRET;
  process.env.TOSS_ALLOWED_ORIGINS = `${MINI}, ${MINI_PRIVATE}/`;
  db.reset();
  getTodayFortune.mockClear();
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

function req(path: string, init: { method?: string; token?: string | null; origin?: string; body?: unknown; raw?: string } = {}): Request {
  const headers: Record<string, string> = {};
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  if (init.origin) headers.origin = init.origin;
  const body = init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  if (body !== undefined) headers["content-type"] = "application/json";
  return new Request(`https://fate-diary.com${path}`, { method: init.method ?? "GET", headers, body });
}

function tossUser(userId: string): string {
  db.rowsOf("night_toss_users").push({ toss_key: `dev:${userId}`, user_id: userId });
  return issueToken(userId).token;
}

describe("CORS 판정 (allowedOrigin)", () => {
  const env = { TOSS_ALLOWED_ORIGINS: `${MINI}, ${MINI_PRIVATE}/` };

  test("목록에 있는 Origin만 — 정확히 같은 값(목록 쪽의 끝 / 와 공백은 무시)", () => {
    expect(allowedOrigin(MINI, env)).toBe(MINI);
    expect(allowedOrigin(MINI_PRIVATE, env)).toBe(MINI_PRIVATE);
    expect(allowedOrigin("https://evil.apps.tossmini.com", env)).toBeNull();
    expect(allowedOrigin(`${MINI}.evil.com`, env)).toBeNull();
    expect(allowedOrigin("http://sajucow.apps.tossmini.com", env)).toBeNull();
    expect(allowedOrigin("https://fate-diary.com", env)).toBeNull();
    expect(allowedOrigin(null, env)).toBeNull();
    expect(allowedOrigin("", env)).toBeNull();
    expect(allowedOrigin("null", env)).toBeNull();
  });

  test("운영이 아니면 http://localhost:<포트>도 — 운영(VERCEL_ENV=production)에서는 목록에 없으면 거절", () => {
    expect(allowedOrigin("http://localhost:5173", env)).toBe("http://localhost:5173");
    expect(allowedOrigin("http://localhost", env)).toBe("http://localhost");
    expect(allowedOrigin("http://localhost:5173", { ...env, VERCEL_ENV: "preview" })).toBe("http://localhost:5173");
    expect(allowedOrigin("http://localhost:5173", { ...env, VERCEL_ENV: "production" })).toBeNull();
    // localhost처럼 보이는 다른 곳
    expect(allowedOrigin("https://localhost:5173", env)).toBeNull();
    expect(allowedOrigin("http://localhost.evil.com", env)).toBeNull();
    expect(allowedOrigin("http://localhost:5173.evil.com", env)).toBeNull();
    expect(allowedOrigin("http://evil.com/?http://localhost:1", env)).toBeNull();
    expect(allowedOrigin("http://127.0.0.1:5173", env)).toBeNull();
  });

  test("목록이 비어 있고 운영이면 아무 Origin도 허용하지 않는다", () => {
    expect(allowedOrigin(MINI, { VERCEL_ENV: "production" })).toBeNull();
    expect(allowedOrigin("http://localhost:3000", { VERCEL_ENV: "production" })).toBeNull();
  });
});

describe("OPTIONS 사전 요청", () => {
  const routes = { account, entry, fortuneStatus, profile, session, today, vote };

  test.each(Object.entries(routes))("%s: 허용된 Origin이면 204 + 허용 헤더", (_name, mod) => {
    const res = mod.OPTIONS(req("/api/toss/x", { method: "OPTIONS", origin: MINI }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(MINI);
    expect(res.headers.get("access-control-allow-headers")).toMatch(/Authorization/);
    expect(res.headers.get("access-control-allow-headers")).toMatch(/Content-Type/);
    for (const m of ["GET", "POST", "PUT", "DELETE"]) expect(res.headers.get("access-control-allow-methods")).toContain(m);
    expect(res.headers.get("vary")).toBe("Origin");
    // 쿠키를 쓰지 않는다
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });

  test("허용되지 않은 Origin에는 CORS 헤더를 붙이지 않는다", () => {
    const res = today.OPTIONS(req("/api/toss/today", { method: "OPTIONS", origin: "https://evil.example" }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(res.headers.get("access-control-allow-methods")).toBeNull();
    expect(res.headers.get("access-control-allow-headers")).toBeNull();
  });
});

describe("인증 없는 요청은 401", () => {
  const calls: [string, (r: Request) => Promise<Response>, string, string][] = [
    ["profile GET", profile.GET, "/api/toss/profile", "GET"],
    ["profile PUT", profile.PUT, "/api/toss/profile", "PUT"],
    ["today GET", today.GET, "/api/toss/today", "GET"],
    ["fortune-status GET", fortuneStatus.GET, "/api/toss/fortune-status?date=2026-12-02&fingerprint=" + "a".repeat(24), "GET"],
    ["vote POST", vote.POST, "/api/toss/vote", "POST"],
    ["entry GET", entry.GET, "/api/toss/entry", "GET"],
    ["entry PUT", entry.PUT, "/api/toss/entry", "PUT"],
    ["entry DELETE", entry.DELETE, "/api/toss/entry?date=2026-12-01", "DELETE"],
    ["account DELETE", account.DELETE, "/api/toss/account", "DELETE"],
  ];

  test.each(calls)("%s: 토큰이 없으면 401이고 DB를 건드리지 않는다", async (_name, handler, path, method) => {
    const body = method === "PUT" || method === "POST" ? { entryDate: "2026-12-01", happiness: 5 } : undefined;
    const res = await handler(req(path, { method, origin: MINI, body }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: expect.any(String) });
    expect(res.headers.get("access-control-allow-origin")).toBe(MINI);
    expect(db.ops).toHaveLength(0);
    expect(db.authLog).toHaveLength(0);
    expect(getTodayFortune).not.toHaveBeenCalled();
  });

  test.each(calls)("%s: 서명이 틀린 토큰 · 만료된 토큰도 401이고 DB를 건드리지 않는다", async (_name, handler, path, method) => {
    db.rowsOf("night_toss_users").push({ toss_key: "dev:a", user_id: "user-a" });
    const forged = issueToken("user-a", { secret: "z".repeat(48) }).token;
    const expired = issueToken("user-a", { now: Date.now() - (TOKEN_TTL_SEC + 60) * 1000 }).token;
    for (const token of [forged, expired, "garbage"]) {
      const res = await handler(req(path, { method, token, body: method === "PUT" || method === "POST" ? {} : undefined }));
      expect(res.status).toBe(401);
    }
    expect(db.ops).toHaveLength(0);
  });

  test("서명이 맞아도 그 사용자가 night_toss_users에 없으면(지운 계정) 401 — 자료 표는 건드리지 않는다", async () => {
    const token = issueToken("user-gone").token;
    const res = await today.GET(req("/api/toss/today", { token }));
    expect(res.status).toBe(401);
    expect(db.ops.map((o) => o.table)).toEqual(["night_toss_users"]);
  });

  test("비밀(TOSS_SESSION_SECRET)이 없으면 전에 낸 토큰도 401", async () => {
    const token = tossUser("user-a");
    delete process.env.TOSS_SESSION_SECRET;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await today.GET(req("/api/toss/today", { token }));
    expect(res.status).toBe(401);
    expect(db.ops).toHaveLength(0);
    spy.mockRestore();
  });

  test("bearerToken: Bearer 꼴만 읽는다", () => {
    expect(bearerToken(req("/x", { token: "abc" }))).toBe("abc");
    expect(bearerToken(req("/x"))).toBeNull();
    expect(bearerToken(new Request("https://x.test/", { headers: { authorization: "Basic abc" } }))).toBeNull();
    expect(bearerToken(new Request("https://x.test/", { headers: { authorization: "Bearer a b" } }))).toBeNull();
  });
});

describe("응답 공통", () => {
  test("허용된 Origin의 응답에만 CORS 헤더가 붙는다. 응답은 저장되지 않는다(no-store)", async () => {
    const token = tossUser("user-a");
    const ok = await profile.GET(req("/api/toss/profile", { token, origin: "http://localhost:5173" }));
    expect(ok.status).toBe(404);
    expect(ok.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(ok.headers.get("content-type")).toMatch(/application\/json/);

    const evil = await profile.GET(req("/api/toss/profile", { token, origin: "https://evil.example" }));
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
    expect(evil.headers.get("vary")).toBe("Origin");

    process.env.VERCEL_ENV = "production";
    const prod = await profile.GET(req("/api/toss/profile", { token, origin: "http://localhost:5173" }));
    expect(prod.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("JSON이 아니거나 객체가 아니거나 너무 큰 본문은 400", async () => {
    const token = tossUser("user-a");
    for (const raw of ["{oops", "[1,2]", '"text"', "null", ""]) {
      const res = await entry.PUT(req("/api/toss/entry", { method: "PUT", token, raw }));
      expect(res.status).toBe(400);
    }
    const big = await entry.PUT(req("/api/toss/entry", { method: "PUT", token, body: { entryDate: "2026-12-01", happiness: 5, note: "가".repeat(MAX_BODY_BYTES) } }));
    expect(big.status).toBe(400);
    expect(db.rowsOf("night_entries")).toHaveLength(0);
  });

  test("안에서 난 오류는 500 + 일반 문구 — 내부 문구는 로그에만 남는다", async () => {
    const token = tossUser("user-a");
    db.state.failOn = { table: "night_saju_profiles", op: "select", error: { message: "relation secret_table does not exist" } };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await profile.GET(req("/api/toss/profile", { token, origin: MINI }));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/secret_table|relation|사주 프로필 읽기/);
    expect(body).toEqual({ error: expect.any(String) });
    expect(res.headers.get("access-control-allow-origin")).toBe(MINI);
    expect(spy).toHaveBeenCalled();
    expect(String(spy.mock.calls[0]![1])).toMatch(/secret_table/);
    spy.mockRestore();
  });
});
