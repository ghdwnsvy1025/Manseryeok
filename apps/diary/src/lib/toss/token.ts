// 앱인토스판 세션 토큰 (2026-12-02). 쿠키를 못 쓰는 미니앱이 Authorization 헤더에 싣는다.
// 모양: `v1.<payload>.<서명>` — payload = base64url(JSON { sub, iat, exp }), 서명 = base64url(HMAC-SHA256(secret, "v1.<payload>")).
// 순수 함수 — 비밀과 시각을 인자로 받을 수 있어 시험에서 바로 부른다. 비밀이 없거나 짧으면 발급도 검증도 실패한다(닫힌 쪽으로).
import { createHmac, timingSafeEqual } from "node:crypto";

/** 토큰 수명: 30일 */
export const TOKEN_TTL_SEC = 30 * 24 * 60 * 60;
/** 비밀의 최소 길이 */
export const MIN_SECRET_LENGTH = 32;
/** 이보다 긴 토큰은 읽지도 않는다 */
const MAX_TOKEN_LENGTH = 1024;
/** 발급 시각이 지금보다 이만큼 넘게 앞서 있으면(서버 사이 시계 차이 허용) 거절 */
const CLOCK_SKEW_SEC = 60;
const PREFIX = "v1";

export interface TokenPayload {
  /** 우리 사용자 id (auth.users.id) */
  sub: string;
  /** 발급 시각(초) */
  iat: number;
  /** 만료 시각(초) */
  exp: number;
}

export interface TokenOptions {
  /** 기본: 환경변수 TOSS_SESSION_SECRET */
  secret?: string | null;
  /** 지금(ms). 기본: Date.now() */
  now?: number;
}

export class TokenSecretError extends Error {
  constructor() {
    super(`TOSS_SESSION_SECRET가 없거나 ${MIN_SECRET_LENGTH}자보다 짧다`);
    this.name = "TokenSecretError";
  }
}

/** 쓸 수 있는 비밀이면 그 값, 아니면 null */
export function usableSecret(secret: string | null | undefined = process.env.TOSS_SESSION_SECRET): string | null {
  return typeof secret === "string" && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function sign(secret: string, data: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

/** 토큰을 발급한다. 비밀을 쓸 수 없으면 TokenSecretError */
export function issueToken(userId: string, opts: TokenOptions = {}): { token: string; expiresAt: string } {
  const secret = usableSecret(opts.secret === undefined ? process.env.TOSS_SESSION_SECRET : opts.secret);
  if (!secret) throw new TokenSecretError();
  if (!userId) throw new Error("토큰 발급: 사용자 id가 없다");
  const iat = Math.floor((opts.now ?? Date.now()) / 1000);
  const payload: TokenPayload = { sub: userId, iat, exp: iat + TOKEN_TTL_SEC };
  const head = `${PREFIX}.${Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")}`;
  return { token: `${head}.${sign(secret, head).toString("base64url")}`, expiresAt: new Date(payload.exp * 1000).toISOString() };
}

export type TokenFailure = "secret" | "format" | "signature" | "payload" | "expired";
export type TokenCheck = { ok: true; userId: string; payload: TokenPayload } | { ok: false; reason: TokenFailure };

/** 토큰을 검증한다. 던지지 않는다 — 어떤 입력이든 ok 아니면 이유 */
export function verifyToken(token: unknown, opts: TokenOptions = {}): TokenCheck {
  const secret = usableSecret(opts.secret === undefined ? process.env.TOSS_SESSION_SECRET : opts.secret);
  if (!secret) return { ok: false, reason: "secret" };
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: "format" };
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX || !parts[1] || !parts[2]) return { ok: false, reason: "format" };
  if (!/^[A-Za-z0-9_-]+$/.test(parts[1]) || !/^[A-Za-z0-9_-]+$/.test(parts[2])) return { ok: false, reason: "format" };

  // 서명부터 — 서명이 맞기 전에는 payload를 해석하지 않는다
  const expected = sign(secret, `${parts[0]}.${parts[1]}`);
  const given = Buffer.from(parts[2], "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "signature" };

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "payload" };
  }
  if (!payload || typeof payload !== "object") return { ok: false, reason: "payload" };
  const { sub, iat, exp } = payload as Record<string, unknown>;
  if (typeof sub !== "string" || !sub || typeof iat !== "number" || typeof exp !== "number" || !Number.isInteger(iat) || !Number.isInteger(exp)) {
    return { ok: false, reason: "payload" };
  }
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (iat > now + CLOCK_SKEW_SEC || exp <= iat) return { ok: false, reason: "payload" };
  if (exp <= now) return { ok: false, reason: "expired" };
  return { ok: true, userId: sub, payload: { sub, iat, exp } };
}
