// 앱인토스판 이용 통계 (/api/toss/track, lib/toss/track.ts): 거르기 · 해시 · 보낼 환경 · PostHog 본문 · 창구 동작.
// 네트워크는 부르지 않는다(fetch 대역), after는 받은 일을 모아 둔다.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createTossFake } from "./helpers/toss-fake";

const db = createTossFake();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminClient: () => db.client }));
const after = vi.fn();
vi.mock("next/server", () => ({ after: (task: unknown) => after(task) }));

import * as track from "@/app/api/toss/track/route";
import { MAX_EVENTS, cleanEvents, distinctIdOf, sendToPostHog, trackingOn } from "@/lib/toss/track";
import { issueToken } from "@/lib/toss/token";

const NOW = Date.parse("2026-12-09T03:00:00Z");
const ENV_KEYS = ["TOSS_SESSION_SECRET", "VERCEL_ENV", "NEXT_PUBLIC_POSTHOG_KEY", "TOSS_TRACK_FORCE"] as const;
const saved: Record<string, string | undefined> = {};
const A = "user-a";
let tokenA = "";

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  process.env.TOSS_SESSION_SECRET = "k".repeat(48);
  db.reset();
  after.mockClear();
  db.rowsOf("night_toss_users").push({ toss_key: "dev:a", user_id: A });
  db.users.push({ id: A });
  tokenA = issueToken(A).token;
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

describe("cleanEvents", () => {
  test("꼴이 맞는 이벤트만, 속성은 글자 · 숫자 · 참거짓 · null만", () => {
    const out = cleanEvents(
      [
        { event: "diary_save", props: { when: "today", happiness: 7, edit: false, mood: null, nested: { a: 1 }, list: [1], nan: Number.NaN }, at: NOW - 1000 },
        { event: "Bad-Name" },
        { event: 42 },
        "diary_save",
        null,
      ],
      NOW,
    );
    expect(out).toEqual([{ event: "diary_save", properties: { when: "today", happiness: 7, edit: false, mood: null }, timestamp: new Date(NOW - 1000).toISOString() }]);
  });

  test("생년월일 · 시각 꼴 이름은 지운다(웹판 BLOCK과 같다)", () => {
    const [e] = cleanEvents([{ event: "onboarding_submit", props: { birthYear: 1995, birth_hour: 9, day: "x", calendar: "solar", time_known: true } }], NOW);
    expect(e!.properties).toEqual({ calendar: "solar", time_known: true });
  });

  test("$는 $pageview와 주소 속성만 — PostHog 내부 값을 흉내 내지 못하게", () => {
    const out = cleanEvents(
      [
        { event: "$pageview", props: { $current_url: "intoss://sajucow-diary/write?date=2026-12-09", $pathname: "/write", $set: "x", distinct_id: "someone" } },
        { event: "$identify", props: {} },
        { event: "$pageleave" },
      ],
      NOW,
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.event).toBe("$pageview");
    // distinct_id는 이름 규칙상 받지만 보낼 때 서버 값이 덮는다(sendToPostHog 시험)
    expect(out[0]!.properties).toEqual({ $current_url: "intoss://sajucow-diary/write?date=2026-12-09", $pathname: "/write", distinct_id: "someone" });
  });

  test("글자는 200자, 속성은 16개, 이벤트는 한 번에 30개까지. 주소의 key=는 뺀다", () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i}`, i]));
    const [e] = cleanEvents([{ event: "x_view", props: { long: "가".repeat(500), $current_url: "intoss://a/stats?key=secret&m=1", ...many } }], NOW);
    expect(String(e!.properties.long)).toHaveLength(200);
    expect(e!.properties.$current_url).toBe("intoss://a/stats?m=1");
    expect(Object.keys(e!.properties)).toHaveLength(16);
    expect(cleanEvents(Array.from({ length: 50 }, () => ({ event: "a" })), NOW)).toHaveLength(MAX_EVENTS);
  });

  test("시각: 하루보다 오래되었거나 5분 넘게 앞이면 받은 때로", () => {
    const at = (v: unknown) => cleanEvents([{ event: "a", at: v }], NOW)[0]!.timestamp;
    expect(at(NOW - 3600_000)).toBe(new Date(NOW - 3600_000).toISOString());
    expect(at(NOW - 2 * 86_400_000)).toBe(new Date(NOW).toISOString());
    expect(at(NOW + 3600_000)).toBe(new Date(NOW).toISOString());
    expect(at("어제")).toBe(new Date(NOW).toISOString());
  });

  test("배열이 아니면 빈 목록", () => {
    expect(cleanEvents(undefined, NOW)).toEqual([]);
    expect(cleanEvents({ event: "a" }, NOW)).toEqual([]);
  });
});

describe("보내기", () => {
  test("distinct_id는 user id의 SHA-256 앞 16자 — 늘 같고, user id가 그대로 드러나지 않는다", () => {
    const id = distinctIdOf(A);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(distinctIdOf(A)).toBe(id);
    expect(distinctIdOf("user-b")).not.toBe(id);
  });

  test("운영 배포에서만 보낸다(키가 있어야), 로컬 · 미리보기는 TOSS_TRACK_FORCE=1일 때만", () => {
    expect(trackingOn({ VERCEL_ENV: "production" })).toBe(false);
    expect(trackingOn({ VERCEL_ENV: "production", NEXT_PUBLIC_POSTHOG_KEY: "phc_x" })).toBe(true);
    expect(trackingOn({ VERCEL_ENV: "preview", NEXT_PUBLIC_POSTHOG_KEY: "phc_x" })).toBe(false);
    expect(trackingOn({ NEXT_PUBLIC_POSTHOG_KEY: "phc_x" })).toBe(false);
    expect(trackingOn({ NEXT_PUBLIC_POSTHOG_KEY: "phc_x", TOSS_TRACK_FORCE: "1" })).toBe(true);
  });

  test("PostHog batch 본문: app = diary-toss, 서버가 정한 distinct_id, 위치 추정 끔", async () => {
    const doFetch = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 200 }));
    const events = cleanEvents([{ event: "diary_save", props: { when: "today", distinct_id: "someone" }, at: NOW }], NOW);
    await sendToPostHog(A, events, { VERCEL_ENV: "production", NEXT_PUBLIC_POSTHOG_KEY: "phc_x" }, doFetch as unknown as typeof fetch);
    expect(doFetch).toHaveBeenCalledTimes(1);
    const [url, init] = doFetch.mock.calls[0]!;
    expect(url).toBe("https://us.i.posthog.com/batch/");
    const body = JSON.parse(String(init.body)) as { api_key: string; batch: { event: string; timestamp: string; properties: Record<string, unknown> }[] };
    expect(body.api_key).toBe("phc_x");
    expect(body.batch).toEqual([
      {
        event: "diary_save",
        timestamp: new Date(NOW).toISOString(),
        properties: { when: "today", distinct_id: distinctIdOf(A), app: "diary-toss", env: "prod", $lib: "diary-toss-server", $geoip_disable: true },
      },
    ]);
  });

  test("보낼 환경이 아니면 부르지 않고, 실패해도 던지지 않는다", async () => {
    const events = cleanEvents([{ event: "a" }], NOW);
    const doFetch = vi.fn(async () => {
      throw new Error("down");
    });
    await sendToPostHog(A, events, { NEXT_PUBLIC_POSTHOG_KEY: "phc_x" }, doFetch as unknown as typeof fetch);
    expect(doFetch).not.toHaveBeenCalled();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(sendToPostHog(A, events, { VERCEL_ENV: "production", NEXT_PUBLIC_POSTHOG_KEY: "phc_x" }, doFetch as unknown as typeof fetch)).resolves.toBeUndefined();
    expect(doFetch).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/toss/track", () => {
  const post = (body: unknown, token: string | null = tokenA) =>
    track.POST(
      new Request("https://fate-diary.com/api/toss/track", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      }),
    );

  test("토큰이 없으면 401", async () => {
    expect((await post({ events: [{ event: "a" }] }, null)).status).toBe(401);
    expect(after).not.toHaveBeenCalled();
  });

  test("걸러진 이벤트가 있으면 응답 뒤에 보낼 일을 맡기고 204", async () => {
    const res = await post({ events: [{ event: "diary_save", props: { when: "today" } }, { event: "BAD" }] });
    expect(res.status).toBe(204);
    expect(after).toHaveBeenCalledTimes(1);
    expect(typeof after.mock.calls[0]![0]).toBe("function");
  });

  test("받을 것이 없으면 아무것도 맡기지 않고 204", async () => {
    expect((await post({ events: [{ event: "$identify" }] })).status).toBe(204);
    expect((await post({})).status).toBe(204);
    expect(after).not.toHaveBeenCalled();
  });
});
