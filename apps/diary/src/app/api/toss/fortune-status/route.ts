// GET /api/toss/fortune-status?date=YYYY-MM-DD&fingerprint=… — 운세가 캐시에 생겼는지 (약속: src/lib/toss/contract.ts).
// fortuneReadyAction(src/app/actions.ts)과 같다: 읽기 한 번뿐, 모델은 부르지 않는다. 값이 이상하면 오류가 아니라 "pending".
// user_id로 거르는 것을 확인한 db 함수: readFortuneCacheRow(.eq user_id).
import { readFortuneCacheRow } from "@/lib/db";
// fortune/index가 아니라 policy에서 — index는 모델까지 끌어온다 (actions.ts와 같은 이유)
import { usableCachedContent } from "@/lib/fortune/policy";
import { parseYmd } from "@/lib/time";
import type { FortuneStatusResponse } from "@/lib/toss/contract";
import { authed, json, preflight } from "@/lib/toss/http";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const GET = authed(async ({ request, userId, admin }) => {
  const params = new URL(request.url).searchParams;
  const date = params.get("date") ?? "";
  const fingerprint = params.get("fingerprint") ?? "";
  const pending = () => json<FortuneStatusResponse>(request, { status: "pending" });
  if (!parseYmd(date) || !/^[0-9a-f]{24}$/.test(fingerprint)) return pending();
  const row = await readFortuneCacheRow(admin, userId, date);
  if (!row || row.profile_fingerprint !== fingerprint) return pending();
  return json<FortuneStatusResponse>(request, { status: usableCachedContent(row.content) ? "ready" : "pending" });
});
