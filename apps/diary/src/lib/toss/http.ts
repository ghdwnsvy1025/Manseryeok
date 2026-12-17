// /api/toss/* 창구 공통 (2026-12-02): CORS, OPTIONS 답, Bearer 토큰 → 사용자, JSON 응답·오류.
//
// 자료 접근 규칙 — 이 경로에는 RLS가 없다.
// 미니앱은 쿠키 세션이 없어 사용자 클라이언트를 만들 수 없다. 그래서 service role 클라이언트(adminClient)를 쓰고,
// 모든 읽기·쓰기에 토큰에서 꺼낸 userId를 명시적으로 건다. 창구가 부르는 lib/db.ts 함수는 user_id로 거르는 것만 쓴다
// (확인한 목록: route 파일마다 위쪽 주석). 요청 본문·주소의 값으로 사용자를 정하지 않는다 — userId는 토큰에서만 온다.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient } from "../supabase/admin";
import type { TossError } from "./contract";
import { TossHttpError, TossNotConfiguredError, TossExchangeNotImplementedError } from "./errors";
import { isTossUser } from "./identity";
import { verifyToken } from "./token";

const LOCALHOST = /^http:\/\/localhost(:\d{1,5})?$/;
const ALLOW_METHODS = "GET, POST, PUT, DELETE, OPTIONS";
const ALLOW_HEADERS = "Authorization, Content-Type";
/** 요청 본문 상한(바이트). 가장 큰 본문(기록 저장: 메모 500자 + 쪽지 100자)도 수 KB다 */
// 명세 77: 일기 5,000자(한글 3바이트 · 이모티콘 4바이트)가 다른 칸과 함께 들어가게 16KB → 32KB
export const MAX_BODY_BYTES = 32 * 1024;

const GENERIC_ERROR = "잠시 뒤 다시 시도해 주세요.";
const UNAUTHORIZED = "세션이 없거나 끝났어요. 다시 열어 주세요.";

/**
 * 이 Origin에 CORS 헤더를 붙여도 되는가. 되면 그 Origin(그대로 돌려줄 값), 아니면 null.
 * 허용: 환경변수 TOSS_ALLOWED_ORIGINS(쉼표 목록, 정확히 같은 값만) + Vercel 운영 배포가 아니면 http://localhost:<포트>.
 */
export function allowedOrigin(origin: string | null | undefined, env: Record<string, string | undefined> = process.env): string | null {
  if (!origin) return null;
  const list = (env.TOSS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (list.includes(origin)) return origin;
  if (env.VERCEL_ENV !== "production" && LOCALHOST.test(origin)) return origin;
  return null;
}

/** 응답에 붙일 CORS 헤더. 허용 목록에 없는 Origin에는 아무것도 붙이지 않는다(Vary만 — 캐시가 Origin별 답을 섞지 않게) */
export function corsHeaders(request: Request): Record<string, string> {
  const origin = allowedOrigin(request.headers.get("origin"));
  return origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : { Vary: "Origin" };
}

/** OPTIONS 사전 요청의 답. 허용되지 않은 Origin이면 CORS 헤더 없이 204 — 브라우저가 본 요청을 막는다 */
export function preflight(request: Request): Response {
  const headers: Record<string, string> = corsHeaders(request);
  if (headers["Access-Control-Allow-Origin"]) {
    headers["Access-Control-Allow-Methods"] = ALLOW_METHODS;
    headers["Access-Control-Allow-Headers"] = ALLOW_HEADERS;
    headers["Access-Control-Max-Age"] = "600";
  }
  return new Response(null, { status: 204, headers });
}

export function json<T>(request: Request, body: T, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export function noContent(request: Request): Response {
  return new Response(null, { status: 204, headers: { ...corsHeaders(request), "Cache-Control": "no-store" } });
}

export function fail(request: Request, status: number, error: string, field?: string): Response {
  const body: TossError = field ? { error, field } : { error };
  return json(request, body, status);
}

/** JSON 본문(객체)을 읽는다. 너무 크거나 JSON이 아니거나 객체가 아니면 TossHttpError(400) */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw new TossHttpError(400, "보낸 내용이 너무 커요.");
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) throw new TossHttpError(400, "보낸 내용이 너무 커요.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new TossHttpError(400, "보낸 내용을 읽지 못했어요.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new TossHttpError(400, "보낸 내용을 읽지 못했어요.");
  return parsed as Record<string, unknown>;
}

/** `Authorization: Bearer <token>`의 토큰. 없거나 꼴이 다르면 null */
export function bearerToken(request: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "");
  return m ? m[1]! : null;
}

export interface AuthedContext {
  request: Request;
  /** 토큰에서 꺼낸 우리 사용자 id — 모든 자료 접근에 이 값을 건다 */
  userId: string;
  /** service role 클라이언트 (RLS 없음) */
  admin: SupabaseClient;
}

/**
 * 토큰을 검증하고 사용자를 정한다. 실패하면 TossHttpError(401).
 * 서명·만료에 더해, 그 사용자가 지금도 night_toss_users에 있는지 본다 — 계정을 지운 뒤 남은 토큰(30일)으로
 * 없는 사용자의 행을 만들려다 500이 되풀이되는 대신 401로 세션을 다시 열게 한다.
 */
export async function requireUser(request: Request): Promise<AuthedContext> {
  const checked = verifyToken(bearerToken(request));
  if (!checked.ok) {
    if (checked.reason === "secret") console.error("[toss] TOSS_SESSION_SECRET가 없거나 짧아 모든 요청이 401이다");
    throw new TossHttpError(401, UNAUTHORIZED);
  }
  const admin = adminClient();
  if (!(await isTossUser(admin, checked.userId))) throw new TossHttpError(401, UNAUTHORIZED);
  return { request, userId: checked.userId, admin };
}

function failureResponse(request: Request, e: unknown): Response {
  if (e instanceof TossHttpError) return fail(request, e.status, e.message, e.field);
  // 내부 문구는 내보내지 않는다 — 로그에만
  console.error(`[toss] ${request.method} ${safePath(request)}`, e);
  if (e instanceof TossNotConfiguredError || e instanceof TossExchangeNotImplementedError) return fail(request, 500, "토스로 시작하기가 아직 준비되지 않았어요.");
  return fail(request, 500, GENERIC_ERROR);
}

function safePath(request: Request): string {
  try {
    return new URL(request.url).pathname;
  } catch {
    return "?";
  }
}

/** 인증 없는 창구(session). 던진 것은 여기서 TossError 응답으로 바뀐다 */
export function open(handler: (request: Request) => Promise<Response>): (request: Request) => Promise<Response> {
  return async (request) => {
    try {
      return await handler(request);
    } catch (e) {
      return failureResponse(request, e);
    }
  };
}

/** 인증이 필요한 창구. 토큰 검증 → 처리 → 오류 변환 */
export function authed(handler: (ctx: AuthedContext) => Promise<Response>): (request: Request) => Promise<Response> {
  return open(async (request) => handler(await requireUser(request)));
}
