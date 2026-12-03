// 토스(앱인토스) 서버와의 교환: 1회용 인증 코드 → 사용자 식별키(anonKey). 토스 서버 호출은 이 파일에만 둔다 (2026-12-03).
//
// 공식 문서에서 확인한 것 (2026-12-03에 읽음):
//   https://developers-apps-in-toss.toss.im/api/user-key  (OpenAPI: exchangeAnonAuthCode)
//   https://developers-apps-in-toss.toss.im/api/response-format · /api/auth
//   https://developers-apps-in-toss.toss.im/documentation/integration/server-api
// - POST https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/users/anon-key/exchange
// - 요청 본문(application/json): {"code": "<미니앱이 SDK로 받은 1회용 코드>"}. 인증은 mTLS 클라이언트 인증서뿐(헤더 없음, 인증서 CN으로 미니앱을 가린다).
// - 성공: HTTP 200 {"resultType":"SUCCESS","success":{"anonKey":"..."}}
// - 실패: 비즈니스 오류도 HTTP 200이다 — {"resultType":"FAIL","success":null,"error":{"errorCode":"4011","reason":"..."}}.
//   resultType이 SUCCESS가 아니면 모두 실패. 이 API의 오류 코드: 4011(인증 코드가 유효하지 않음 — 만료·이미 씀·틀림을 따로 나누지 않는다),
//   4095(요청 한도 초과, error.data.retryAfterSeconds). 본문 형식 오류는 HTTP 400, 분류되지 않은 서버 오류는 HTTP 500.
//
// 로그·오류 문구에 인증 코드·식별키·인증서 내용을 넣지 않는다.
import "server-only";
import { request as httpsRequest } from "node:https";
import { TossHttpError, TossNotConfiguredError } from "./errors";

export const TOSS_API_ORIGIN = "https://apps-in-toss-api.toss.im";
export const EXCHANGE_PATH = "/api-partner/v1/apps-in-toss/users/anon-key/exchange";
/** 토스 서버를 기다리는 시간(연결부터 응답 끝까지) */
export const EXCHANGE_TIMEOUT_MS = 5000;
/** 응답 본문 상한(바이트). 정상 응답은 수백 바이트다 */
export const MAX_RESPONSE_BYTES = 64 * 1024;
/** 문서의 비즈니스 오류 코드 */
const CODE_INVALID_AUTH_CODE = "4011";
const CODE_RATE_LIMITED = "4095";

const EXPIRED_MESSAGE = "토스 인증이 끝났거나 이미 쓰였어요. 다시 열어 주세요.";

export interface TossSendRequest {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: string;
  /** PEM 클라이언트 인증서 · 개인키 */
  cert: string;
  key: string;
  timeoutMs: number;
  maxBytes: number;
  signal: AbortSignal;
}
export interface TossSendResponse {
  status: number;
  body: string;
}
/** fetch 구실을 하는 함수 — 시험에서 가짜로 바꾼다 */
export type TossSend = (req: TossSendRequest) => Promise<TossSendResponse>;

/** 토스 쪽 장애·시간 초과·깨진 응답. 창구는 500 + 일반 문구로 답하고 이 문구는 로그에만 남는다 */
export class TossExchangeError extends Error {
  readonly kind: "timeout" | "network" | "http" | "malformed" | "fail" | "rate-limit";
  constructor(kind: TossExchangeError["kind"], message: string) {
    super(`앱인토스 교환 실패(${kind}): ${message}`);
    this.name = "TossExchangeError";
    this.kind = kind;
  }
}

const PEM_BLOCK = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;

/** PEM 덩어리마다 본문의 공백을 걷고 64자씩 다시 끊는다 — 줄바꿈이 빈칸으로 바뀌었거나 한 줄로 붙은 값도 고친다 */
function rebuildPem(text: string): string | null {
  const blocks: string[] = [];
  for (const m of text.matchAll(PEM_BLOCK)) {
    const label = m[1]!;
    const body = m[2]!.replace(/\s+/g, "");
    if (!body || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return null;
    blocks.push(`-----BEGIN ${label}-----\n${body.match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`);
  }
  return blocks.length ? blocks.join("") : null;
}

function unquoteAndUnescape(raw: string): string {
  let s = raw.trim();
  if (s.length >= 2 && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))) s = s.slice(1, -1).trim();
  // 줄바꿈이 `\n` 두 글자로 들어온 경우
  return s.replace(/\\r\\n|\\n|\\r/g, "\n").trim();
}

/**
 * 환경변수 값 → PEM. 받는 꼴: PEM 원문(여러 줄), 줄바꿈이 `\n` 글자로 들어온 PEM, 한 줄로 붙은 PEM, 그리고 그 파일을 통째로 base64로 감싼 값.
 * `-----BEGIN`으로 시작하지 않으면 base64로 풀어 본다. PEM이 아니면 null.
 */
export function normalizePem(raw: string | undefined | null): string | null {
  if (typeof raw !== "string") return null;
  let text = unquoteAndUnescape(raw);
  if (!text) return null;
  if (!text.startsWith("-----BEGIN")) {
    const compact = text.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(compact)) return null;
    text = unquoteAndUnescape(Buffer.from(compact.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    if (!text.startsWith("-----BEGIN")) return null;
  }
  return rebuildPem(text);
}

/** 환경변수에서 인증서·개인키를 읽는다. 없거나 PEM이 아니면 TossNotConfiguredError (문구에 값은 넣지 않는다) */
export function loadMtlsCredentials(env: Record<string, string | undefined> = process.env): { cert: string; key: string } {
  if (!env.TOSS_MTLS_CERT || !env.TOSS_MTLS_KEY) throw new TossNotConfiguredError("TOSS_MTLS_CERT · TOSS_MTLS_KEY가 없다");
  const cert = normalizePem(env.TOSS_MTLS_CERT);
  const key = normalizePem(env.TOSS_MTLS_KEY);
  if (!cert || !/-----BEGIN CERTIFICATE-----/.test(cert)) throw new TossNotConfiguredError("TOSS_MTLS_CERT가 PEM 인증서가 아니다 (_public.crt 파일 내용이어야 한다)");
  if (!key || !/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(key)) throw new TossNotConfiguredError("TOSS_MTLS_KEY가 PEM 개인키가 아니다 (_private.key 파일 내용이어야 한다)");
  return { cert, key };
}

/** Node https로 클라이언트 인증서를 붙여 보낸다. 응답이 상한을 넘으면 끊는다. `request`는 시험용 주입 자리 */
export function httpsSend(req: TossSendRequest, request: typeof httpsRequest = httpsRequest): Promise<TossSendResponse> {
  return new Promise<TossSendResponse>((resolve, reject) => {
    const url = new URL(req.url);
    const out = request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        method: req.method,
        headers: { ...req.headers, "Content-Length": String(Buffer.byteLength(req.body, "utf8")) },
        cert: req.cert,
        key: req.key,
        timeout: req.timeoutMs,
        signal: req.signal,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > req.maxBytes) {
            out.destroy();
            reject(new TossExchangeError("malformed", "응답이 너무 크다"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", (e: Error) => reject(e));
      },
    );
    out.on("timeout", () => out.destroy(new TossExchangeError("timeout", "응답이 없다")));
    out.on("error", (e: Error) => reject(e));
    out.end(req.body);
  });
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** 토스가 준 문구를 로그에 남길 때: 인증 코드가 되비쳐 있으면 지우고 짧게 */
function safeReason(reason: unknown, code: string): string {
  if (typeof reason !== "string") return "";
  return reason.split(code).join("[code]").replace(/\s+/g, " ").slice(0, 120);
}

export interface ExchangeDeps {
  send?: TossSend;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
}

/**
 * 1회용 인증 코드 → 사용자 식별키(anonKey).
 * - 유효하지 않은 코드(만료·이미 씀·틀림 — 토스 오류 코드 4011): TossHttpError(401). 클라이언트가 코드를 새로 받아 세션을 다시 연다.
 * - 인증서 환경변수가 없거나 PEM이 아님: TossNotConfiguredError.
 * - 시간 초과, 연결 실패, 깨진 응답, 요청 한도 초과(4095), 그 밖의 실패: TossExchangeError (창구에서 500 + 일반 문구).
 */
export async function exchangeAuthCode(code: string, deps: ExchangeDeps = {}): Promise<string> {
  const { cert, key } = loadMtlsCredentials(deps.env);
  const send = deps.send ?? httpsSend;
  const timeoutMs = deps.timeoutMs ?? EXCHANGE_TIMEOUT_MS;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TossExchangeError("timeout", `${timeoutMs}ms 안에 답이 없다`));
    }, timeoutMs);
  });

  let res: TossSendResponse;
  try {
    const sending = send({
      url: TOSS_API_ORIGIN + EXCHANGE_PATH,
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ code }),
      cert,
      key,
      timeoutMs,
      maxBytes: MAX_RESPONSE_BYTES,
      signal: controller.signal,
    });
    // 시간 제한에 져서 버려진 뒤의 실패가 처리되지 않은 거절로 남지 않게 한다
    sending.catch(() => {});
    res = await Promise.race([sending, deadline]);
  } catch (e) {
    if (e instanceof TossExchangeError) throw e;
    // 원래 오류에는 인증서 경로·내용이 섞일 수 있어 종류(code · name)만 남긴다
    const tag = (e as { code?: unknown } | null)?.code ?? (e as { name?: unknown } | null)?.name ?? "unknown";
    throw new TossExchangeError("network", String(tag).slice(0, 60));
  } finally {
    clearTimeout(timer);
  }

  if (typeof res.body !== "string" || Buffer.byteLength(res.body, "utf8") > MAX_RESPONSE_BYTES) throw new TossExchangeError("malformed", `HTTP ${res.status}, 응답이 너무 크다`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(res.body);
  } catch {
    throw new TossExchangeError(res.status === 200 ? "malformed" : "http", `HTTP ${res.status}, JSON이 아니다`);
  }
  const envelope = asRecord(parsed);
  if (!envelope) throw new TossExchangeError("malformed", `HTTP ${res.status}, 객체가 아니다`);

  const error = asRecord(envelope.error);
  const errorCode = error && (typeof error.errorCode === "string" || typeof error.errorCode === "number") ? String(error.errorCode) : "";
  const resultType = typeof envelope.resultType === "string" ? envelope.resultType : "";

  if (res.status === 200 && resultType === "SUCCESS") {
    const anonKey = asRecord(envelope.success)?.anonKey;
    if (typeof anonKey !== "string" || !anonKey.trim()) throw new TossExchangeError("malformed", "성공 응답에 anonKey가 없다");
    return anonKey;
  }

  // 문서: 비즈니스 오류는 HTTP 200 + resultType FAIL. 4011만 "코드를 새로 받아 다시" 갈래다
  if (res.status === 200 && errorCode === CODE_INVALID_AUTH_CODE) throw new TossHttpError(401, EXPIRED_MESSAGE, "authCode");
  if (errorCode === CODE_RATE_LIMITED) throw new TossExchangeError("rate-limit", `HTTP ${res.status}, errorCode 4095`);
  if (res.status !== 200) throw new TossExchangeError("http", `HTTP ${res.status}, errorCode ${errorCode || "?"} ${safeReason(error?.reason, code)}`.trim());
  if (!resultType) throw new TossExchangeError("malformed", "resultType이 없다");
  throw new TossExchangeError("fail", `resultType ${resultType.slice(0, 40)}, errorCode ${errorCode || "?"} ${safeReason(error?.reason, code)}`.trim());
}
