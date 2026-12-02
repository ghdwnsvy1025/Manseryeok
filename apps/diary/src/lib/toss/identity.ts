// 토스 사용자 식별키 ↔ 우리 사용자 (2026-12-02). 표: night_toss_users (supabase/migrations/0008_toss_users.sql — service role만 접근).
// 여기 함수는 모두 service role 클라이언트(adminClient)로 부른다.
import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureUserRow } from "../db";
import { TossExchangeNotImplementedError, TossHttpError, TossNotConfiguredError } from "./errors";
import type { SessionRequest } from "./contract";

const TABLE = "night_toss_users";

/** 개발용 가짜 식별키: 영문·숫자·밑줄·붙임표 1~64자 */
const DEV_KEY = /^[A-Za-z0-9_-]{1,64}$/;
/**
 * authCode: 공백 없는 ASCII 8~512자. 실제 꼴은 토스 문서로 확인하기 전이라 좁게 잡지 않는다 —
 * 여기서는 터무니없는 입력(빈 값, 아주 긴 값, 제어문자)만 토스 서버에 가기 전에 거른다.
 */
const AUTH_CODE = /^[\x21-\x7e]{8,512}$/;

/** 개발용 devKey를 받아도 되는가: TOSS_DEV_AUTH=1 이고 Vercel 운영 배포가 아닐 때만 */
export function devAuthAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.TOSS_DEV_AUTH === "1" && env.VERCEL_ENV !== "production";
}

/**
 * 토스 서버와의 교환: 1회용 authCode → 사용자 식별키. 토스 서버 호출은 이 함수 하나에만 둔다.
 *
 * TODO(mTLS 인증서 발급 뒤): 공식 문서대로 구현한다.
 *   https://developers-apps-in-toss.toss.im/guide/authentication/anonymous-key-auth-code
 * 문서를 보고 채울 것: 부를 주소, 요청 본문 꼴, 응답에서 식별키가 든 자리, 실패 응답(만료·이미 쓴 코드)의 구분.
 * 인증서는 환경변수 TOSS_MTLS_CERT · TOSS_MTLS_KEY(PEM)로 받는다. 주소나 요청 꼴을 추측해 적지 않는다.
 * 만료·이미 쓴 코드는 TossHttpError(401)로 바꿔 던질 것 — 클라이언트가 코드를 새로 받아 다시 연다.
 */
export async function exchangeAuthCode(code: string): Promise<string> {
  void code;
  const cert = process.env.TOSS_MTLS_CERT;
  const key = process.env.TOSS_MTLS_KEY;
  if (!cert || !key) throw new TossNotConfiguredError("TOSS_MTLS_CERT · TOSS_MTLS_KEY가 없다");
  throw new TossExchangeNotImplementedError();
}

/**
 * 세션 요청 본문 → 토스 식별키. 입력이 잘못됐으면 TossHttpError(400).
 * devKey가 들어 있으면 개발용 경로로만 본다(허용 조건이 아니면 거절 — authCode로 넘어가지 않는다).
 */
export async function tossKeyFromSessionRequest(
  body: SessionRequest,
  deps: { exchange?: (code: string) => Promise<string>; env?: Record<string, string | undefined> } = {},
): Promise<string> {
  const { authCode, devKey } = body as { authCode?: unknown; devKey?: unknown };
  if (devKey !== undefined && devKey !== null) {
    if (!devAuthAllowed(deps.env)) throw new TossHttpError(400, "이 방법으로는 시작할 수 없어요.", "devKey");
    if (typeof devKey !== "string" || !DEV_KEY.test(devKey)) throw new TossHttpError(400, "개발용 열쇠가 올바르지 않아요.", "devKey");
    return `dev:${devKey}`;
  }
  if (typeof authCode !== "string" || !AUTH_CODE.test(authCode)) throw new TossHttpError(400, "토스 인증 코드가 올바르지 않아요.", "authCode");
  const key = await (deps.exchange ?? exchangeAuthCode)(authCode);
  // 교환이 돌려준 값도 믿지 않는다: 빈 값이면 사용자를 만들지 않고, dev: 머리는 개발용 식별키 자리라 실제 키가 그 자리를 차지하지 못하게 한다
  if (typeof key !== "string" || !key || key.length > 512) throw new Error("토스 교환이 식별키를 주지 않았다");
  return key.startsWith("dev:") ? `toss:${key}` : key;
}

async function findUserId(admin: SupabaseClient, tossKey: string): Promise<string | null> {
  const { data, error } = await admin.from(TABLE).select("user_id").eq("toss_key", tossKey).maybeSingle();
  if (error) throw new Error(`토스 사용자 읽기: ${error.message}`);
  return (data as { user_id: string } | null)?.user_id ?? null;
}

/** 이 사용자가 지금도 토스 사용자로 남아 있는가 — 계정을 지운 뒤(연결 끊기 포함)에는 남아 있던 토큰이 더 통하지 않게 한다 */
export async function isTossUser(admin: SupabaseClient, userId: string): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await admin.from(TABLE).select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`토스 사용자 확인: ${error.message}`);
  return Boolean(data);
}

/**
 * 이메일·비밀번호 없는 새 사용자. supabase-js 타입(AdminUserAttributes)은 이메일 없는 생성을 받지만,
 * 인증 서버(supabase/auth internal/api/admin.go adminUserCreate)는 이메일도 전화도 없으면
 * "Cannot create a user without either an email or phone"으로 거절한다(2026-12-02 master 원문 확인).
 * 그래서 먼저 이메일 없이 해 보고, 거절되면 아무에게도 가지 않는 주소(.invalid는 RFC 2606 예약 — 메일이 나갈 수 없다)로 다시 만든다.
 * 주소에는 토스 식별키를 넣지 않는다(무작위 값). 비밀번호는 주지 않는다 — 이 계정으로 로그인하는 길은 우리 토큰뿐이다.
 */
async function createAuthUser(admin: SupabaseClient): Promise<string> {
  const user_metadata = { via: "toss" };
  const first = await admin.auth.admin.createUser({ user_metadata });
  if (!first.error && first.data.user) return first.data.user.id;
  const second = await admin.auth.admin.createUser({ email: `toss-${randomUUID()}@toss.fate-diary.invalid`, email_confirm: true, user_metadata });
  if (second.error || !second.data.user) throw new Error(`토스 사용자 만들기: ${second.error?.message ?? first.error?.message ?? "사용자 없음"}`);
  return second.data.user.id;
}

/** unique 충돌 (Postgres 23505) */
function isDuplicate(error: { code?: string; message: string }): boolean {
  return error.code === "23505" || /duplicate key/i.test(error.message);
}

/**
 * 식별키의 우리 사용자. 있으면 그 사용자, 없으면 새로 만든다(인증 사용자 → 이음 행 → night_profiles 행).
 * 같은 식별키로 동시에 두 번 불려도 사용자는 하나다: 이음 행의 기본 키(toss_key)가 한 쪽만 받아 주고,
 * 진 쪽은 방금 만든 인증 사용자를 지운 뒤 이긴 쪽의 행을 다시 읽는다.
 */
export async function resolveTossUser(admin: SupabaseClient, tossKey: string): Promise<{ userId: string; isNew: boolean }> {
  if (!tossKey) throw new Error("토스 식별키가 없다");
  const existing = await findUserId(admin, tossKey);
  if (existing) return { userId: existing, isNew: false };

  const userId = await createAuthUser(admin);
  const { error } = await admin.from(TABLE).insert({ toss_key: tossKey, user_id: userId });
  if (error) {
    // 이음 행을 못 넣었으면 방금 만든 사용자는 주인 없는 계정이다 — 남기지 않는다
    const { error: cleanup } = await admin.auth.admin.deleteUser(userId);
    if (cleanup) console.error("[toss] 주인 없는 사용자 지우기 실패", userId, cleanup.message);
    if (isDuplicate(error)) {
      const winner = await findUserId(admin, tossKey);
      if (winner) return { userId: winner, isNew: false };
    }
    throw new Error(`토스 사용자 잇기: ${error.message}`);
  }
  await ensureUserRow(admin, userId, "손님");
  return { userId, isNew: true };
}
