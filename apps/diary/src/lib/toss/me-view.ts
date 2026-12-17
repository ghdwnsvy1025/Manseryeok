// 나 탭(src/app/me/page.tsx)의 계산을 그대로 옮긴 순수 함수 — DB 행을 받아 약속(contract.ts)의 MeView를 만든다.
//
// 나중에 합칠 것: 이 파일은 me/page.tsx 안의 지역 로직(달력 날들 · 두 날 카드 · 예상 카드 · 30일 창 자르기 · 기록 목록 · 팡 재료)을
// **그대로 옮긴 중복**이다(page.tsx를 고치지 않으려고). page.tsx의 그 부분이 바뀌면 여기도 같이 바꾼다 — 같은 lib 함수를 같은 인자로 부른다.
// 다른 점: ① 유료 풀이가 열렸는지(paidReadingOpen)는 묻지 않는다(앱인토스판에는 권유가 없다) ② 쓰이지 않는 countEntries는 읽지 않는다.
// DB를 읽는 쪽은 me.ts(서버), 앱인토스판의 가짜 서버(apps/toss/src/api/mock.ts)도 이 함수를 쓴다 — 목과 서버가 같은 값을 낸다.
import { buildMonth, resolveMonth } from "../calendar";
import { characterOfGanji } from "../character";
import { birthProfileOf, type EntryRow, type SajuProfileRow, type StatsEntry } from "../db";
import { fitPercent } from "../fortune/personal";
import { dayGanji } from "../ganji";
import { sajuChart } from "../saju/chart";
import { bestWorstDays, fortuneAccuracy, growingSeries, habitOf, happinessSeries, monthlySeries, moodTop, nextUnlock, streakOf, type PickedDay } from "../stats/extra";
import { forecastWindow, type ForecastDay } from "../stats/forecast";
import { albumRoundOf, byBranch, byElement, byStem, ganjiGrid, highlights, rowProgressOf } from "../stats/ganji";
import { eventOfDate } from "../stats/events";
import { termBoardOf, termProgressOf } from "../stats/jeolgi";
import { forecastVersus, happyWhen, INSIGHT_UNLOCK_DAYS } from "../stats/insight";
import { stateByGlyph } from "../stats/states";
import { addDays, formatKoreanDate, parseYmd, relativeDayWord } from "../time";
import type { MeDayCard, MeDayEntry, MeDayInfo, MeForecastCard, MeSaved, MeView } from "./contract";

export interface MeQuery {
  /** 달력에 보여 줄 달 "YYYY-MM" */
  calYm: string;
  /** 방금 저장한 날(없거나 잘못됐으면 null) */
  savedDate: string | null;
}

/** 주소의 m · d · saved를 page.tsx와 같은 규칙으로 읽는다 */
export function meQueryOf(params: { m?: string | null; d?: string | null; saved?: string | null }, today: string): MeQuery {
  const { m, d, saved } = params;
  const dParam = d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today ? d : null;
  const calYm = resolveMonth(dParam ? dParam.slice(0, 7) : (m ?? undefined), today);
  const savedDate = saved && parseYmd(saved) && saved <= today ? saved : null;
  return { calYm, savedDate };
}

/** 운세 점수를 읽기 시작하는 날 — 1년 보기(월별 평균)까지, 최근 12달 */
export function fortuneScoresFrom(today: string): string {
  return `${addDays(today, -365).slice(0, 7)}-01`;
}

export interface MeViewInput extends MeQuery {
  today: string;
  profile: SajuProfileRow;
  /** listEntriesForStats */
  all: StatsEntry[];
  /** listFortuneScores(fortuneScoresFrom(today)) */
  fortuneScores: { fortune_date: string; score: number }[];
  /** listEntriesInMonth(calYm) */
  monthEntries: EntryRow[];
  /** savedDate가 있으면 getEntry(savedDate), 없으면 null */
  savedEntry: EntryRow | null;
  /** savedDate가 있으면 listEntries(8), 없으면 [] */
  recent: EntryRow[];
  /** listFortuneVotes */
  votes: { fortune_date: string; vote: 1 | -1 }[];
  /** listEntries(400) */
  recordRows: EntryRow[];
}

const strip = (label: string): string => label.replace(/\s*\S+요일$/, "");
const dayEntryOf = (e: EntryRow): MeDayEntry => ({ happiness: e.happiness, moods: e.moods, note: e.note, areas: e.areas ?? null, states: e.states ?? null, tomorrowNote: e.tomorrow_note ?? null });

export function meViewOf(input: MeViewInput): MeView {
  const { today, profile, all, fortuneScores, monthEntries, savedEntry, recent, votes, recordRows, calYm, savedDate } = input;

  // 달력: 그 달 기록을 한 번에 받아 날짜 낱장을 화면에서 바로 그린다
  const calMonth = buildMonth(calYm, all, today);
  const calDays: Record<string, MeDayInfo> = {};
  const byDate = new Map(monthEntries.map((e) => [e.entry_date, e]));
  for (const c of calMonth.weeks.flat()) {
    if (!c.date || c.isFuture) continue;
    const e = byDate.get(c.date);
    calDays[c.date] = { ganjiKo: dayGanji(c.date).ko, entry: e ? dayEntryOf(e) : null };
  }

  const toCard = (p: PickedDay | null): MeDayCard | null => {
    if (!p) return null;
    const g = dayGanji(p.date);
    return { date: p.date, label: strip(formatKoreanDate(p.date)), happiness: p.happiness, moods: p.moods, ganjiKo: g.ko, faceSrc: characterOfGanji(g.ko).faceSrc };
  };
  const toForecast = (f: ForecastDay): MeForecastCard => ({ date: f.date, label: strip(formatKoreanDate(f.date)), ganjiKo: f.ganjiKo, faceSrc: characterOfGanji(f.ganjiKo).faceSrc, reason: f.reason });

  // 명세 47: 오늘 다음 날부터 30일의 좋을 날 · 조심할 날 셋씩. 달력은 다음 달까지만 넘어가므로 다음 달 말일에서 자른다 (2026-12-02)
  const [ty, tm] = today.split("-").map(Number) as [number, number, number];
  const untilNextMonthEnd = Math.round((Date.UTC(ty, tm + 1, 0) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const window30 = forecastWindow({ pillars: profile.pillars, profile: birthProfileOf(profile), entries: all, from: today, days: Math.min(30, untilNextMonthEnd), pick: 3 });
  const marks: Record<string, "best" | "worst"> = {};
  for (const f of window30.best) marks[f.date] = "best";
  for (const f of window30.worst) marks[f.date] = "worst";

  const allPick = bestWorstDays(all);
  const series = growingSeries(happinessSeries(all, fortuneScores, today, 30));
  const yearSeries = growingSeries(monthlySeries(all, fortuneScores, today, 12));
  const cells = ganjiGrid(all);
  // 명세 70: 절기 도장 — 기록한 날들(지난 날을 나중에 채운 것도)
  const dates = all.map((e) => e.entry_date);

  // 팡 재료: 저장한 날의 일진 카드 + 그날 행복도 도장 + 지난 도장(최근 7개, 그날 제외)
  let saved: MeSaved | null = null;
  if (savedDate && savedEntry) {
    const g = dayGanji(savedDate);
    const yesterday = addDays(today, -1);
    saved = {
      date: savedDate,
      ganjiKo: g.ko,
      ganjiHanja: g.hanja,
      cardSrc: characterOfGanji(g.ko).cardSrc,
      when: relativeDayWord(savedDate, today),
      whenKind: savedDate === today ? "today" : savedDate === yesterday ? "yesterday" : "past",
      happiness: savedEntry.happiness,
      recentHappiness: recent.filter((e) => e.entry_date !== savedDate).slice(0, 7).map((e) => e.happiness),
      signatureTail: `${savedEntry.happiness}|${savedEntry.moods.join(",")}|${savedEntry.note ?? ""}|${savedEntry.promise ?? ""}`,
      unlockLeft: INSIGHT_UNLOCK_DAYS - all.length,
      row: rowProgressOf(cells, savedEntry.day_ganji_index, savedDate),
      term: termProgressOf(dates, savedDate),
      event: eventOfDate(savedDate) ?? undefined,
    };
  }

  return {
    insight: { open: all.length >= INSIGHT_UNLOCK_DAYS, left: Math.max(0, INSIGHT_UNLOCK_DAYS - all.length), unlockDays: INSIGHT_UNLOCK_DAYS },
    habitThisMonth: habitOf(all, today).thisMonth,
    streak: streakOf(all, today),
    chart: sajuChart(profile.pillars, birthProfileOf(profile), today),
    forecast: { best: window30.best.map(toForecast), worst: window30.worst.map(toForecast), marks },
    calendar: { month: calMonth, days: calDays },
    grid: { cells, todayIndex: dayGanji(today).index, filled: cells.filter((c) => c.n > 0).length, round: albumRoundOf(cells) },
    terms: termBoardOf(dates, today),
    stats: {
      highlights: highlights(all),
      fitPercent: fitPercent(all.length),
      stems: byStem(all),
      branches: byBranch(all),
      elements: byElement(all),
      moods: moodTop(all, 3),
      series,
      yearSeries,
      // 그래프는 최근 30일 기록 2일부터
      chartReady: series.filter((p) => p.happiness !== null).length >= 2,
      unlock: nextUnlock({ days: all.length, votes: votes.length, months: yearSeries.filter((p) => p.happiness !== null).length }),
      accuracy: fortuneAccuracy(votes),
    },
    glyphStates: stateByGlyph(all),
    records: recordRows.map((e) => ({ date: e.entry_date, ganjiKo: dayGanji(e.entry_date).ko, entry: dayEntryOf(e) })),
    happy: happyWhen(all, profile.pillars.day.stem),
    versus: forecastVersus(all, fortuneScores),
    bestDay: toCard(allPick.best),
    worstDay: toCard(allPick.worst),
    saved,
  };
}
