// GET /api/toss/me?m=&d=&saved= — 나 탭 한 장의 재료 (약속: src/lib/toss/contract.ts MeResponse). 몸은 src/lib/toss/me.ts · me-view.ts (me/page.tsx와 같은 계산).
// user_id로 거르는 것을 확인한 db 함수: getSajuProfile, listEntriesForStats, listFortuneScores, listEntriesInMonth, getEntry, listEntries, listFortuneVotes (모두 .eq user_id).
// 주소의 값(m · d · saved)은 어느 달 · 어느 날을 볼지만 정한다 — 누구의 것인지는 토큰에서만 온다.
// 나 탭의 낱장들은 열릴 때 서버에 더 묻지 않는다(전부 이 응답으로 그린다) — 그래서 낱장용 창구는 따로 없다.
import type { MeResponse } from "@/lib/toss/contract";
import { authed, json, preflight } from "@/lib/toss/http";
import { buildMe } from "@/lib/toss/me";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const GET = authed(async ({ request, userId, admin }) => {
  const q = new URL(request.url).searchParams;
  return json<MeResponse>(request, await buildMe(admin, userId, { m: q.get("m"), d: q.get("d"), saved: q.get("saved") }));
});
