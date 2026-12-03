// src/lib/toss/exchange.ts: PEM 정규화, 토스 서버와의 교환(성공 · 문서의 실패 코드 · 시간 초과 · 깨진 응답 · 환경변수 없음), https 호출부.
// 진짜 네트워크는 쓰지 않는다 — 호출부(send)와 https.request를 가짜로 바꾼다.
import { EventEmitter } from "node:events";
import { generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { TossHttpError, TossNotConfiguredError } from "@/lib/toss/errors";
import {
  EXCHANGE_PATH,
  MAX_RESPONSE_BYTES,
  TOSS_API_ORIGIN,
  TossExchangeError,
  exchangeAuthCode,
  httpsSend,
  loadMtlsCredentials,
  normalizePem,
  type TossSend,
  type TossSendRequest,
} from "@/lib/toss/exchange";

// 시험용 값: 개인키는 그 자리에서 만든 것, 인증서는 꼴만 PEM인 가짜(가짜 호출부는 TLS를 하지 않는다)
const KEY_PEM = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const CERT_BODY = Buffer.from("fake-certificate-bytes-".repeat(12)).toString("base64");
const CERT_PEM = `-----BEGIN CERTIFICATE-----\n${CERT_BODY.match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----\n`;
const ENV = { TOSS_MTLS_CERT: CERT_PEM, TOSS_MTLS_KEY: KEY_PEM };
const CODE = "auth-code-SECRET-1234567890";
const ANON = "anon-key-SECRET-abcdef";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const reply = (status: number, body: unknown): TossSend => async () => ({ status, body: typeof body === "string" ? body : JSON.stringify(body) });
const fail = (errorCode: string, extra: Record<string, unknown> = {}) => ({ resultType: "FAIL", success: null, error: { errorType: 0, errorCode, reason: "사유", data: {}, title: null, ...extra } });

afterEach(() => {
  vi.useRealTimers();
});

describe("PEM 정규화", () => {
  test("원문(여러 줄)은 그대로 — 끝 줄바꿈 하나로 맞춘다", () => {
    expect(normalizePem(CERT_PEM)).toBe(CERT_PEM);
    expect(normalizePem(KEY_PEM)).toBe(KEY_PEM);
    expect(normalizePem(`\n  ${CERT_PEM.trimEnd()}  \n\n`)).toBe(CERT_PEM);
    expect(normalizePem(CERT_PEM.replace(/\n/g, "\r\n"))).toBe(CERT_PEM);
  });

  test("파일을 통째로 base64로 감싼 값을 푼다 (줄이 끊긴 base64, CRLF 파일도)", () => {
    expect(normalizePem(b64(CERT_PEM))).toBe(CERT_PEM);
    expect(normalizePem(b64(KEY_PEM))).toBe(KEY_PEM);
    expect(normalizePem(b64(CERT_PEM).match(/.{1,76}/g)!.join("\n"))).toBe(CERT_PEM);
    expect(normalizePem(b64(CERT_PEM.replace(/\n/g, "\r\n")))).toBe(CERT_PEM);
  });

  test("줄바꿈이 \\n 글자로 들어온 값, 따옴표로 감싼 값, 한 줄로 붙은 값을 고친다", () => {
    expect(normalizePem(CERT_PEM.replace(/\n/g, "\\n"))).toBe(CERT_PEM);
    expect(normalizePem(`"${KEY_PEM.replace(/\n/g, "\\n")}"`)).toBe(KEY_PEM);
    expect(normalizePem(CERT_PEM.replace(/\n/g, "\\r\\n"))).toBe(CERT_PEM);
    expect(normalizePem(CERT_PEM.trim().replace(/\n/g, " "))).toBe(CERT_PEM);
    expect(normalizePem(b64(CERT_PEM.replace(/\n/g, "\\n")))).toBe(CERT_PEM);
  });

  test("인증서 사슬(덩어리 둘)도 지킨다", () => {
    expect(normalizePem(b64(CERT_PEM + CERT_PEM))).toBe(CERT_PEM + CERT_PEM);
  });

  test.each([["없음", undefined], ["빈 값", ""], ["공백", "   "], ["아무 글자", "cert"], ["base64지만 PEM이 아님", b64("hello world, not a pem")], ["머리만", "-----BEGIN CERTIFICATE-----"], ["본문이 base64가 아님", "-----BEGIN CERTIFICATE-----\n한글\n-----END CERTIFICATE-----"]])("PEM이 아니면 null (%s)", (_n, raw) => {
    expect(normalizePem(raw)).toBeNull();
  });
});

describe("환경변수", () => {
  test.each([["둘 다 없음", {}], ["인증서만", { TOSS_MTLS_CERT: CERT_PEM }], ["개인키만", { TOSS_MTLS_KEY: KEY_PEM }], ["PEM이 아님", { TOSS_MTLS_CERT: "cert", TOSS_MTLS_KEY: "key" }], ["둘이 뒤바뀜", { TOSS_MTLS_CERT: KEY_PEM, TOSS_MTLS_KEY: CERT_PEM }]])("%s → '아직 설정 전' 오류, 토스 서버에 가지 않는다", async (_n, env) => {
    const send = vi.fn();
    await expect(exchangeAuthCode(CODE, { env, send })).rejects.toBeInstanceOf(TossNotConfiguredError);
    expect(send).not.toHaveBeenCalled();
  });

  test("오류 문구에 값이 들어가지 않는다", () => {
    try {
      loadMtlsCredentials({ TOSS_MTLS_CERT: KEY_PEM, TOSS_MTLS_KEY: CERT_PEM });
      expect.unreachable();
    } catch (e) {
      expect(String((e as Error).message)).not.toContain(CERT_BODY.slice(0, 20));
      expect(String((e as Error).message)).not.toContain("BEGIN");
    }
  });

  test("base64로 감싼 값도 받는다", () => {
    expect(loadMtlsCredentials({ TOSS_MTLS_CERT: b64(CERT_PEM), TOSS_MTLS_KEY: b64(KEY_PEM) })).toEqual({ cert: CERT_PEM, key: KEY_PEM });
  });
});

describe("교환", () => {
  test("성공: 문서의 주소 · 본문으로 보내고 success.anonKey를 돌려준다", async () => {
    const seen: TossSendRequest[] = [];
    const send: TossSend = async (req) => {
      seen.push(req);
      return { status: 200, body: JSON.stringify({ resultType: "SUCCESS", success: { anonKey: ANON } }) };
    };
    expect(await exchangeAuthCode(CODE, { env: ENV, send })).toBe(ANON);
    expect(seen).toHaveLength(1);
    const req = seen[0]!;
    expect(req.url).toBe("https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/users/anon-key/exchange");
    expect(req.url).toBe(TOSS_API_ORIGIN + EXCHANGE_PATH);
    expect(req.method).toBe("POST");
    expect(req.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(req.body)).toEqual({ code: CODE });
    expect(req.cert).toBe(CERT_PEM);
    expect(req.key).toBe(KEY_PEM);
    expect(req.timeoutMs).toBe(5000);
    expect(req.maxBytes).toBe(MAX_RESPONSE_BYTES);
  });

  test("4011(유효하지 않은 코드 — 만료 · 이미 씀 · 틀림) → TossHttpError 401", async () => {
    const p = exchangeAuthCode(CODE, { env: ENV, send: reply(200, fail("4011")) });
    await expect(p).rejects.toBeInstanceOf(TossHttpError);
    await expect(p).rejects.toMatchObject({ status: 401, field: "authCode" });
  });

  test("4095(요청 한도 초과) → 일반 오류(401이 아니다)", async () => {
    const p = exchangeAuthCode(CODE, { env: ENV, send: reply(200, fail("4095", { data: { retryAfterSeconds: 3 } })) });
    await expect(p).rejects.toBeInstanceOf(TossExchangeError);
    await expect(p).rejects.toMatchObject({ kind: "rate-limit" });
  });

  test.each([
    ["HTTP 200 + 모르는 오류 코드", 200, fail("9999"), "fail"],
    ["HTTP 200 + resultType이 FAIL이 아닌 실패(INTERNAL_ERROR)", 200, { resultType: "INTERNAL_ERROR", error: { errorCode: "x", reason: "y" } }, "fail"],
    ["HTTP 400 본문 형식 오류", 400, { resultType: "FAIL", success: null, error: { errorCode: "INVALID_PARAMETER", reason: "요청에 실패했습니다.", data: { errorDetails: [{ field: "code", message: "m", rejectedValue: CODE }] } } }, "http"],
    ["HTTP 500", 500, fail("5000"), "http"],
    ["HTTP 500 + SUCCESS 꼴(믿지 않는다)", 500, { resultType: "SUCCESS", success: { anonKey: ANON } }, "http"],
    ["HTTP 401 + 4011(문서 밖의 조합 — 다시 열라고 하지 않는다)", 401, fail("4011"), "http"],
  ])("%s → 일반 오류", async (_n, status, body, kind) => {
    const p = exchangeAuthCode(CODE, { env: ENV, send: reply(status, body) });
    await expect(p).rejects.toBeInstanceOf(TossExchangeError);
    await expect(p).rejects.toMatchObject({ kind });
    await expect(p).rejects.not.toBeInstanceOf(TossHttpError);
  });

  test.each([
    ["JSON이 아님", 200, "<html>bad gateway</html>"],
    ["빈 본문", 200, ""],
    ["객체가 아님", 200, "[1,2]"],
    ["null", 200, "null"],
    ["resultType 없음", 200, "{}"],
    ["SUCCESS인데 success 없음", 200, { resultType: "SUCCESS" }],
    ["SUCCESS인데 anonKey가 빈 값", 200, { resultType: "SUCCESS", success: { anonKey: "" } }],
    ["SUCCESS인데 anonKey가 문자열이 아님", 200, { resultType: "SUCCESS", success: { anonKey: 123 } }],
    ["SUCCESS인데 success가 문자열", 200, { resultType: "SUCCESS", success: ANON }],
    ["상한을 넘는 본문", 200, JSON.stringify({ resultType: "SUCCESS", success: { anonKey: ANON }, pad: "x".repeat(MAX_RESPONSE_BYTES) })],
  ])("깨진 응답(%s) → 일반 오류", async (_n, status, body) => {
    const p = exchangeAuthCode(CODE, { env: ENV, send: reply(status, body) });
    await expect(p).rejects.toBeInstanceOf(TossExchangeError);
    await expect(p).rejects.toMatchObject({ kind: "malformed" });
  });

  test("시간 초과: 답이 오지 않으면 제한 시간 뒤 일반 오류로 끝나고, 호출부에 중단 신호를 준다", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const send: TossSend = (req) => {
      signal = req.signal;
      return new Promise(() => {});
    };
    const p = exchangeAuthCode(CODE, { env: ENV, send });
    const settled = expect(p).rejects.toMatchObject({ name: "TossExchangeError", kind: "timeout" });
    await vi.advanceTimersByTimeAsync(4999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    await settled;
    expect(signal?.aborted).toBe(true);
  });

  test("연결 실패 → 일반 오류. 원래 오류 문구는 옮기지 않고 종류만 남긴다", async () => {
    const send: TossSend = async () => {
      throw Object.assign(new Error(`connect failed with ${CERT_BODY}`), { code: "ECONNRESET" });
    };
    const p = exchangeAuthCode(CODE, { env: ENV, send });
    await expect(p).rejects.toMatchObject({ kind: "network" });
    await expect(p).rejects.toThrow("ECONNRESET");
    await expect(p).rejects.not.toThrow(CERT_BODY.slice(0, 16));
  });

  test("어느 실패든 오류 문구에 인증 코드 · 식별키 · 인증서 · 개인키가 없다", async () => {
    const cases: TossSend[] = [
      reply(200, fail("4011", { reason: `code ${CODE} is invalid` })),
      reply(200, fail("9999", { reason: `code ${CODE} is invalid` })),
      reply(400, { resultType: "FAIL", error: { errorCode: "INVALID_PARAMETER", reason: `bad ${CODE}`, data: { errorDetails: [{ field: "code", rejectedValue: CODE }] } } }),
      reply(500, `oops ${CODE}`),
      reply(200, { resultType: "SUCCESS", success: { anonKey: "", echoed: ANON } }),
      async () => {
        throw new Error(`boom ${CODE} ${KEY_PEM}`);
      },
    ];
    for (const send of cases) {
      const e = (await exchangeAuthCode(CODE, { env: ENV, send }).catch((x: unknown) => x)) as Error;
      expect(e).toBeInstanceOf(Error);
      const text = `${e.name} ${e.message}`;
      expect(text).not.toContain(CODE);
      expect(text).not.toContain(ANON);
      expect(text).not.toContain(CERT_BODY.slice(0, 16));
      expect(text).not.toContain("PRIVATE KEY");
    }
  });
});

describe("https 호출부", () => {
  type Opts = Record<string, unknown>;
  function fakeRequest(respond: (res: EventEmitter & { statusCode?: number }, out: EventEmitter & { destroyed: boolean }) => void) {
    const calls: { opts: Opts; written: string }[] = [];
    const request = ((opts: Opts, cb: (res: EventEmitter) => void) => {
      const out = Object.assign(new EventEmitter(), {
        destroyed: false,
        destroy(err?: Error) {
          out.destroyed = true;
          if (err) queueMicrotask(() => out.emit("error", err));
        },
        end(body: string) {
          calls.push({ opts, written: body });
          const res = Object.assign(new EventEmitter(), { statusCode: 200 });
          queueMicrotask(() => {
            cb(res);
            respond(res, out);
          });
        },
      });
      return out;
    }) as unknown as Parameters<typeof httpsSend>[1];
    return { request, calls };
  }
  const req = (over: Partial<TossSendRequest> = {}): TossSendRequest => ({
    url: TOSS_API_ORIGIN + EXCHANGE_PATH,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: CODE }),
    cert: CERT_PEM,
    key: KEY_PEM,
    timeoutMs: 5000,
    maxBytes: 100,
    signal: new AbortController().signal,
    ...over,
  });

  test("클라이언트 인증서 · 개인키를 붙여 문서의 호스트 · 경로로 POST한다", async () => {
    const { request, calls } = fakeRequest((res) => {
      res.emit("data", Buffer.from('{"resultType":'));
      res.emit("data", Buffer.from('"SUCCESS"}'));
      res.emit("end");
    });
    expect(await httpsSend(req(), request)).toEqual({ status: 200, body: '{"resultType":"SUCCESS"}' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.opts).toMatchObject({ protocol: "https:", hostname: "apps-in-toss-api.toss.im", port: 443, path: EXCHANGE_PATH, method: "POST", cert: CERT_PEM, key: KEY_PEM, timeout: 5000 });
    expect((calls[0]!.opts.headers as Record<string, string>)["Content-Length"]).toBe(String(Buffer.byteLength(calls[0]!.written)));
    expect(JSON.parse(calls[0]!.written)).toEqual({ code: CODE });
  });

  test("응답이 상한을 넘으면 끊고 던진다", async () => {
    let destroyed = false;
    const { request } = fakeRequest((res, out) => {
      res.emit("data", Buffer.alloc(60));
      res.emit("data", Buffer.alloc(60));
      destroyed = out.destroyed;
    });
    await expect(httpsSend(req(), request)).rejects.toMatchObject({ kind: "malformed" });
    expect(destroyed).toBe(true);
  });

  test("소켓이 멈추면(timeout) 끊고 시간 초과로 던진다. 연결 오류는 그대로 던진다", async () => {
    const stalled = fakeRequest((_res, out) => out.emit("timeout"));
    await expect(httpsSend(req(), stalled.request)).rejects.toMatchObject({ kind: "timeout" });
    const broken = fakeRequest((_res, out) => out.emit("error", Object.assign(new Error("x"), { code: "ECONNREFUSED" })));
    await expect(httpsSend(req(), broken.request)).rejects.toMatchObject({ code: "ECONNREFUSED" });
  });
});
