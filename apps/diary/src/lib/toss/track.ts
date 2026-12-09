// 앱인토스판 이용 통계 (2026-12-09, 토스 2판부터): 미니앱이 모아 보낸 이벤트를 걸러 PostHog로 옮긴다.
//
// 서버를 거치는 까닭: 미니앱이 바깥 주소(posthog.com)를 직접 부르지 않게, 사용자 식별값을 서버에서만 다루게.
// 원칙은 웹판과 같다(lib/analytics/core.ts, docs/측정.md): 이름 붙인 이벤트만, 생년월일 · 시각 · 이름 · 일기 본문은 보내지 않는다(BLOCK),
// 사용자는 우리 user id의 SHA-256 앞 16자. 같은 PostHog 프로젝트(Default project)에 app = "diary-toss" 이름표로 담는다.
// 1판(2026-12-09 출시판)은 이 창구를 부르지 않는다 — 개인정보처리방침에 PostHog를 적은 2판부터만 들어온다.
// 운영 배포(VERCEL_ENV=production)에서만 보낸다. 로컬 · 미리보기 배포는 TOSS_TRACK_FORCE=1일 때만.
import "server-only";
import { createHash } from "node:crypto";
import { cleanProps, sanitize } from "@/lib/analytics/core";

const DEFAULT_HOST = "https://us.i.posthog.com";
/** 한 요청에 받는 이벤트 수 (미니앱은 20개씩 보낸다) */
export const MAX_EVENTS = 30;
const MAX_PROPS = 16;
const MAX_STRING = 200;
const EVENT_NAME = /^\$?[a-z][a-z0-9_]{0,47}$/;
const PROP_NAME = /^\$?[A-Za-z][A-Za-z0-9_]{0,39}$/;
/** $로 시작해도 받는 이벤트 · 속성 — 나머지 $는 PostHog 내부 값을 흉내 낼 수 있어 버린다 */
const SPECIAL_EVENTS = new Set(["$pageview"]);
const SPECIAL_PROPS = new Set(["$current_url", "$pathname"]);
const PAST_MS = 24 * 3600_000;
const FUTURE_MS = 5 * 60_000;

type Value = string | number | boolean | null;
export interface CleanEvent {
  event: string;
  properties: Record<string, Value>;
  /** ISO 시각 */
  timestamp: string;
}

function cleanValue(v: unknown): Value | undefined {
  if (v === null) return null;
  if (typeof v === "string") return v.slice(0, MAX_STRING);
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "boolean") return v;
  return undefined;
}

/** 받은 본문의 events → 보낼 이벤트. 꼴이 틀린 이벤트 · 속성은 조용히 버린다(통계 때문에 화면이 실패하지 않게) */
export function cleanEvents(raw: unknown, now: number): CleanEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: CleanEvent[] = [];
  for (const item of raw.slice(0, MAX_EVENTS)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const { event, props, at } = item as { event?: unknown; props?: unknown; at?: unknown };
    if (typeof event !== "string" || !EVENT_NAME.test(event)) continue;
    if (event.startsWith("$") && !SPECIAL_EVENTS.has(event)) continue;
    const kept: Record<string, Value> = {};
    if (props && typeof props === "object" && !Array.isArray(props)) {
      for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
        if (Object.keys(kept).length >= MAX_PROPS) break;
        if (!PROP_NAME.test(k) || (k.startsWith("$") && !SPECIAL_PROPS.has(k))) continue;
        const cv = cleanValue(v);
        if (cv !== undefined) kept[k] = cv;
      }
    }
    // BLOCK(생년월일 · 시각 이름) 지우기 + 주소의 key= 빼기 — 웹판이 보내기 직전에 하는 것과 같다
    const properties = sanitize(cleanProps(kept)) as Record<string, Value>;
    const t = typeof at === "number" && Number.isFinite(at) && at >= now - PAST_MS && at <= now + FUTURE_MS ? at : now;
    out.push({ event, properties, timestamp: new Date(t).toISOString() });
  }
  return out;
}

/** 우리 user id → PostHog distinct_id (웹판 hashUserId와 같은 꼴) */
export function distinctIdOf(userId: string): string {
  return createHash("sha256").update(userId).digest("hex").slice(0, 16);
}

/** 보낼 환경인가 */
export function trackingOn(env: Record<string, string | undefined> = process.env): boolean {
  if (!env.NEXT_PUBLIC_POSTHOG_KEY) return false;
  return env.VERCEL_ENV === "production" || env.TOSS_TRACK_FORCE === "1";
}

/** PostHog batch API로 보낸다. 실패해도 던지지 않는다(로그만) */
export async function sendToPostHog(
  userId: string,
  events: CleanEvent[],
  env: Record<string, string | undefined> = process.env,
  doFetch: typeof fetch = fetch,
): Promise<void> {
  if (!events.length || !trackingOn(env)) return;
  const host = (env.NEXT_PUBLIC_POSTHOG_HOST || DEFAULT_HOST).replace(/\/+$/, "");
  const distinct_id = distinctIdOf(userId);
  const envName = env.VERCEL_ENV === "production" ? "prod" : "dev";
  const batch = events.map((e) => ({
    event: e.event,
    timestamp: e.timestamp,
    properties: { ...e.properties, distinct_id, app: "diary-toss", env: envName, $lib: "diary-toss-server", $geoip_disable: true },
  }));
  try {
    const res = await doFetch(`${host}/batch/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: env.NEXT_PUBLIC_POSTHOG_KEY, batch }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.warn(`[toss-track] PostHog ${res.status}`);
  } catch (e) {
    console.warn("[toss-track] PostHog에 보내지 못했다", e);
  }
}
