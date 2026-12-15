// GET /api/toss/me의 몸 — 나 탭(src/app/me/page.tsx)이 읽는 것을 같은 db 함수로 읽어 me-view.ts에 넘긴다.
// page.tsx와 다른 점: 사용자 클라이언트(RLS) 대신 service role 클라이언트 + 명시적 userId. 유료 풀이가 열렸는지(바깥 호출)는 묻지 않는다.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getEntry, getSajuProfile, listEntries, listEntriesForStats, listEntriesInMonth, listFortuneScores, listFortuneVotes, readFortuneHeadline } from "../db";
import { todayKST } from "../time";
import type { MeResponse } from "./contract";
import { fortuneScoresFrom, meQueryOf, meViewOf } from "./me-view";
import { profileViewOf } from "./views";

export async function buildMe(admin: SupabaseClient, userId: string, params: { m?: string | null; d?: string | null; saved?: string | null }): Promise<MeResponse> {
  const today = todayKST();
  const { calYm, savedDate } = meQueryOf(params, today);
  const [profile, all, fortuneScores, monthEntries, savedEntry, recent, votes, recordRows, savedMorning] = await Promise.all([
    getSajuProfile(admin, userId),
    listEntriesForStats(admin, userId),
    listFortuneScores(admin, userId, fortuneScoresFrom(today)),
    listEntriesInMonth(admin, userId, calYm),
    savedDate ? getEntry(admin, userId, savedDate) : Promise.resolve(null),
    savedDate ? listEntries(admin, userId, 8) : Promise.resolve([]),
    listFortuneVotes(admin, userId),
    // 명세 50: 날짜 낱장의 "전체 보기" 목록과 달력에 없는 달의 날짜 낱장에 쓴다. 최근 400개
    listEntries(admin, userId, 400),
    // 명세 65: 저장 팡의 "아침 운세" 한 줄
    savedDate ? readFortuneHeadline(admin, userId, savedDate) : Promise.resolve(null),
  ]);
  // 생년월일이 없으면 화면이 온보딩으로 보낸다
  if (!profile) return { today, profile: null, me: null };
  return { today, profile: profileViewOf(profile), me: meViewOf({ today, profile, all, fortuneScores, monthEntries, savedEntry, recent, votes, recordRows, calYm, savedDate, savedMorning }) };
}
