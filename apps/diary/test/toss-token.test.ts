// 앱인토스판 세션 토큰 (src/lib/toss/token.ts): 발급 · 검증, 변조 · 만료 · 다른 비밀 · 형식 오류, 비밀이 없으면 닫힌다
import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { MIN_SECRET_LENGTH, TOKEN_TTL_SEC, TokenSecretError, issueToken, usableSecret, verifyToken } from "@/lib/toss/token";

const SECRET = "s".repeat(40);
const NOW = Date.parse("2026-12-02T03:00:00Z");
const USER = "5b0c6e0e-0000-4000-8000-000000000001";

/** 서명은 맞지만 내용이 우리 꼴이 아닌 토큰 */
function signed(payload: unknown, secret = SECRET): string {
  const head = `v1.${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
  return `${head}.${createHmac("sha256", secret).update(head).digest("base64url")}`;
}

describe("발급과 검증", () => {
  test("발급한 토큰은 같은 비밀로 검증되고 사용자 id가 나온다. 수명은 30일", () => {
    const { token, expiresAt } = issueToken(USER, { secret: SECRET, now: NOW });
    const r = verifyToken(token, { secret: SECRET, now: NOW + 1000 });
    expect(r).toEqual({ ok: true, userId: USER, payload: { sub: USER, iat: NOW / 1000, exp: NOW / 1000 + TOKEN_TTL_SEC } });
    expect(TOKEN_TTL_SEC).toBe(30 * 24 * 60 * 60);
    expect(expiresAt).toBe(new Date(NOW + TOKEN_TTL_SEC * 1000).toISOString());
  });

  test("만료 직전까지는 통하고, 만료 시각부터는 expired", () => {
    const { token } = issueToken(USER, { secret: SECRET, now: NOW });
    expect(verifyToken(token, { secret: SECRET, now: NOW + (TOKEN_TTL_SEC - 1) * 1000 }).ok).toBe(true);
    expect(verifyToken(token, { secret: SECRET, now: NOW + TOKEN_TTL_SEC * 1000 })).toEqual({ ok: false, reason: "expired" });
  });

  test("다른 비밀로 서명한 토큰은 signature", () => {
    const { token } = issueToken(USER, { secret: "x".repeat(40), now: NOW });
    expect(verifyToken(token, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "signature" });
  });
});

describe("변조", () => {
  const { token } = issueToken(USER, { secret: SECRET, now: NOW });
  const [v, payload, sig] = token.split(".") as [string, string, string];

  test("내용을 바꾸면(다른 사용자 · 늘린 만료) signature", () => {
    const other = Buffer.from(JSON.stringify({ sub: "someone-else", iat: NOW / 1000, exp: NOW / 1000 + TOKEN_TTL_SEC })).toString("base64url");
    expect(verifyToken(`${v}.${other}.${sig}`, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "signature" });
    const longer = Buffer.from(JSON.stringify({ sub: USER, iat: NOW / 1000, exp: NOW / 1000 + TOKEN_TTL_SEC * 100 })).toString("base64url");
    expect(verifyToken(`${v}.${longer}.${sig}`, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "signature" });
  });

  test("서명을 한 글자 바꾸거나 자르거나 비우면 통하지 않는다", () => {
    const flipped = sig.slice(0, -2) + (sig.at(-2) === "A" ? "B" : "A") + sig.at(-1);
    expect(verifyToken(`${v}.${payload}.${flipped}`, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "signature" });
    expect(verifyToken(`${v}.${payload}.${sig.slice(0, 10)}`, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "signature" });
    expect(verifyToken(`${v}.${payload}.`, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "format" });
  });
});

describe("형식 오류", () => {
  test.each([
    ["문자열이 아님", null],
    ["문자열이 아님(숫자)", 42],
    ["빈 문자열", ""],
    ["조각이 둘", "v1.abc"],
    ["조각이 넷", "v1.a.b.c"],
    ["다른 머리", "v2.abc.def"],
    ["base64url이 아닌 글자", "v1.a+b/.c=="],
    ["아주 긴 값", `v1.${"a".repeat(2000)}.b`],
  ])("%s → format", (_name, value) => {
    expect(verifyToken(value, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "format" });
  });

  test("서명은 맞아도 내용이 우리 꼴이 아니면 payload", () => {
    const sec = NOW / 1000;
    for (const p of [
      "not-json-object",
      null,
      { iat: sec, exp: sec + 10 },
      { sub: "", iat: sec, exp: sec + 10 },
      { sub: 1, iat: sec, exp: sec + 10 },
      { sub: USER, iat: "x", exp: sec + 10 },
      { sub: USER, iat: sec, exp: sec + 0.5 },
      { sub: USER, iat: sec + 10, exp: sec + 5 },
      // 발급 시각이 한참 앞날 — 우리가 낸 토큰이 아니다
      { sub: USER, iat: sec + 3600, exp: sec + 7200 },
    ]) {
      expect(verifyToken(signed(p), { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "payload" });
    }
    // JSON이 아닌 내용
    const head = `v1.${Buffer.from("{oops").toString("base64url")}`;
    const bad = `${head}.${createHmac("sha256", SECRET).update(head).digest("base64url")}`;
    expect(verifyToken(bad, { secret: SECRET, now: NOW })).toEqual({ ok: false, reason: "payload" });
  });
});

describe("비밀이 없거나 짧으면 닫힌다", () => {
  test("발급은 던지고 검증은 실패한다", () => {
    const good = issueToken(USER, { secret: SECRET, now: NOW }).token;
    for (const secret of [null, "", "short", "a".repeat(MIN_SECRET_LENGTH - 1)]) {
      expect(() => issueToken(USER, { secret, now: NOW })).toThrow(TokenSecretError);
      expect(verifyToken(good, { secret, now: NOW })).toEqual({ ok: false, reason: "secret" });
    }
    expect(MIN_SECRET_LENGTH).toBe(32);
  });

  test("짧은 비밀로 서명한 토큰도, 그 짧은 비밀로는 검증되지 않는다", () => {
    expect(verifyToken(signed({ sub: USER, iat: NOW / 1000, exp: NOW / 1000 + 10 }, "short"), { secret: "short", now: NOW })).toEqual({ ok: false, reason: "secret" });
  });

  test("인자를 안 주면 환경변수 TOSS_SESSION_SECRET를 쓴다", () => {
    const before = process.env.TOSS_SESSION_SECRET;
    try {
      delete process.env.TOSS_SESSION_SECRET;
      expect(usableSecret()).toBeNull();
      expect(() => issueToken(USER)).toThrow(TokenSecretError);
      process.env.TOSS_SESSION_SECRET = SECRET;
      expect(usableSecret()).toBe(SECRET);
      expect(verifyToken(issueToken(USER).token)).toMatchObject({ ok: true, userId: USER });
    } finally {
      if (before === undefined) delete process.env.TOSS_SESSION_SECRET;
      else process.env.TOSS_SESSION_SECRET = before;
    }
  });

  test("사용자 id 없이 발급하지 않는다", () => {
    expect(() => issueToken("", { secret: SECRET, now: NOW })).toThrow();
  });
});
