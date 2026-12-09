// POST /api/toss/track — 미니앱 이용 통계 (약속: src/lib/toss/contract.ts TrackRequest, 2026-12-09 토스 2판부터).
// 받은 이벤트를 걸러(lib/toss/track.ts cleanEvents) 응답 뒤에 PostHog로 옮긴다. DB는 읽지도 쓰지도 않는다(토큰 확인의 사용자 있음 확인만).
// 통계 때문에 화면이 실패하지 않게 꼴이 틀린 이벤트는 조용히 버리고 늘 204.
import { after } from "next/server";
import { authed, noContent, preflight, readJson } from "@/lib/toss/http";
import { cleanEvents, sendToPostHog } from "@/lib/toss/track";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const POST = authed(async ({ request, userId }) => {
  const body = await readJson(request);
  const events = cleanEvents(body.events, Date.now());
  if (events.length) after(() => sendToPostHog(userId, events));
  return noContent(request);
});
