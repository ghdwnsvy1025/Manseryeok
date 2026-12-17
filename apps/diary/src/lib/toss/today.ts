// GET /api/toss/today의 몸 — 오늘 화면(src/app/page.tsx)이 하는 일을 JSON으로.
//
// 나중에 합칠 것: 이 파일은 page.tsx의 읽기·계산 순서와 startFortune을 **그대로 옮긴 중복**이다
// (page.tsx를 고치지 않으려고 — 앱인토스판을 더하는 일이 기존 웹을 건드리지 않게). page.tsx의 그 부분이 바뀌면 여기도 같이 바꾼다.
// 다른 점은 둘뿐이다: ① 사용자 클라이언트(RLS) 대신 service role 클라이언트 + 명시적 userId ② Google 연결 안내(linkPrompt)는 읽지 않는다.
import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { characterOfGanji } from "../character";
import { birthProfileOf, getEntry, getFortuneVote, getSajuProfile, listEntriesForStats, readFortuneCacheRow } from "../db";
import { FORTUNE_VERSION, cachedFortuneContent, fingerprint, getTodayFortune, type FortuneRequest } from "../fortune";
import { withLivePersonal } from "../fortune/live";
import { recallOf } from "../fortune/recall";
import { gapNotice } from "../gap";
import { dayGanji } from "../ganji";
import { streakOf } from "../stats/extra";
import { dayQuestionOf, lookBackDateOf, lookBackOf } from "../stats/question";
import { addDays, formatKoreanDate, hourKST, todayKST } from "../time";
import { nightCarryDate } from "../writeNav";
import { yearFlowOf } from "../saju/yearFlow";
import { albumRoundOfIndexes } from "../stats/ganji";
import { todayCueOf } from "../stats/cue";
import type { FortuneState, TodayResponse } from "./contract";
import { entryViewOf, profileViewOf } from "./views";

/**
 * 캐시가 없는(또는 지문이 다른) 날의 운세 생성 — 응답 안에서 기다리지 않는다 (page.tsx startFortune과 같다).
 * 시작만 하고 `after()`로 응답이 끝난 뒤에도 함수가 살아 있게 둔다. 화면은 fortune-status를 몇 초마다 묻는다.
 * 하루 상한·재생성 한도·같은 사람 같은 날 묶기(inFlight)는 getTodayFortune 안에 있다 — 웹과 같은 길을 탄다.
 */
function startFortune(req: FortuneRequest): void {
  const running = getTodayFortune(req).then(
    () => undefined,
    (e) => console.error("오늘 운세", e),
  );
  after(() => running);
}

export async function buildToday(admin: SupabaseClient, userId: string): Promise<TodayResponse> {
  const today = todayKST();
  const ganji = dayGanji(today);
  const hour = hourKST();
  const night = hour >= 18 || hour < 5;
  const yesterday = addDays(today, -1);

  const [profile, entry, yesterdayEntry, entries, cachedRow, vote] = await Promise.all([
    getSajuProfile(admin, userId),
    getEntry(admin, userId, today),
    getEntry(admin, userId, yesterday),
    listEntriesForStats(admin, userId),
    readFortuneCacheRow(admin, userId, today),
    getFortuneVote(admin, userId, today),
  ]);

  let fortune: FortuneState | null = null;
  let recall: TodayResponse["recall"] = null;
  if (profile) {
    const birth = birthProfileOf(profile);
    const cachedRaw = cachedFortuneContent(cachedRow ?? null, profile.pillars, birth);
    const cachedFortune = cachedRaw ? withLivePersonal(cachedRaw, entries, today) : null;
    if (cachedFortune) {
      fortune = { status: "ready", content: cachedFortune, vote };
      recall = recallOf(entries, today, cachedFortune.core ? [cachedFortune.core.dayLuck.stem.family, cachedFortune.core.dayLuck.branch.family] : [], profile.pillars.day.stem);
    } else {
      startFortune({ date: today, pillars: profile.pillars, profile: birth, entries, owner: { userId }, cached: cachedRow });
      fortune = { status: "pending", fingerprint: fingerprint(profile.pillars, birth) };
    }
  }

  const carry = nightCarryDate(today, hour, entries.some((e) => e.entry_date === yesterday));
  const gap = gapNotice(entries.map((e) => e.entry_date), today, Boolean(carry));
  // 명세 74: 쉬어도 이어지는 연속(웹 app/page.tsx와 같은 함수)
  const streak = streakOf(entries, today);
  // 명세 75: 오늘의 질문 + 60일 전 같은 날의 한 줄(웹 app/page.tsx와 같은 규칙). 그날 한 줄은 화면에만 — 운세 글감에는 안 간다
  const asks = Boolean(profile) && !carry;
  const backDate = asks && !entry ? lookBackDateOf(entries, today, ganji.index) : null;
  const backEntry = backDate ? await getEntry(admin, userId, backDate).catch(() => null) : null;

  return {
    today,
    dateLabel: formatKoreanDate(today),
    ganji: { ko: ganji.ko, hanja: ganji.hanja, faceSrc: characterOfGanji(ganji.ko).faceSrc },
    profile: profile ? profileViewOf(profile) : null,
    fortuneVersion: FORTUNE_VERSION,
    fortune,
    fortuneDefaultOpen: !night || entries.length === 0,
    recall,
    entry: entry ? entryViewOf(entry) : null,
    carryDate: carry,
    yesterdayNote: yesterdayEntry?.tomorrow_note ?? null,
    gap,
    news: {
      sameGanjiTimes: entries.filter((e) => e.day_ganji_index === ganji.index).length,
      metCards: new Set(entries.map((e) => e.day_ganji_index)).size,
      streak: streak.current,
      rests: streak.rests,
      // 명세 70 절기 칩은 뺐다(2026-12-17 주인 "절기를 없애줘") — term을 보내지 않으면 4·5·6판 앱도 연속 기록 칩으로 돌아간다
      // 명세 72: 60칸을 다 모은 뒤의 바퀴(웹 app/page.tsx와 같은 함수)
      round: albumRoundOfIndexes(entries.map((e) => e.day_ganji_index)),
    },
    // 명세 73: 오늘 쓰면 무엇이 되나 — 생년월일 전 · 새벽에 어제를 쓰는 때는 없다(웹 app/page.tsx와 같은 규칙. 웹은 생년월일 전이면 첫 화면으로 보낸다)
    cue: !profile || carry ? null : todayCueOf({ today, todayIndex: ganji.index, entries }),
    question: asks ? dayQuestionOf(ganji.ko, ganji.index) : null,
    lookBack: lookBackOf(backDate, backEntry?.note || backEntry?.diary?.split("\n")[0], today, ganji.ko),
    // 명세 68: 올해 흐름은 오늘 화면으로 (웹 app/page.tsx와 같은 함수 · 같은 인자)
    yearFlow: profile ? yearFlowOf(profile.pillars, today) : null,
  };
}
