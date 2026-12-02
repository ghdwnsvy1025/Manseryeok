// GET /api/toss/today — 오늘 화면 한 장의 재료 (약속: src/lib/toss/contract.ts). 몸은 src/lib/toss/today.ts (page.tsx와 같은 순서).
// user_id로 거르는 것을 확인한 db 함수: getSajuProfile, getEntry, listEntriesForStats, readFortuneCacheRow, getFortuneVote (모두 .eq user_id).
// 운세 생성(getTodayFortune)은 owner.userId로 night_fortunes를 거른다(fortune/cache.ts ownerFilter).
import type { TodayResponse } from "@/lib/toss/contract";
import { authed, json, preflight } from "@/lib/toss/http";
import { buildToday } from "@/lib/toss/today";

export const dynamic = "force-dynamic";
/** 운세 생성이 응답 뒤(after)에도 끊기지 않게 — page.tsx와 같은 값 */
export const maxDuration = 60;

export const OPTIONS = preflight;

export const GET = authed(async ({ request, userId, admin }) => json<TodayResponse>(request, await buildToday(admin, userId)));
