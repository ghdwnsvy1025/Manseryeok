// 나 탭 ← apps/diary/src/app/me/page.tsx. 구조 · 클래스 · 글귀는 그대로, 서버가 하던 읽기 · 계산만 getMe()(GET /api/toss/me)로 바꿨다.
// 조각(달력 · 날짜 낱장 · 60갑자 · 만세력 · 물음 인장 · 통계 서랍 · 팡)은 고치지 않고 그대로 쓴다. 낱장은 열릴 때 서버에 더 묻지 않는다.
// 뺀 것(앱인토스: 밖으로 나가는 링크 · 자사 서비스 유도 금지):
//   - 만세력 낱장 끝의 "사주카우에서 더 보기" 칸(유료 풀이 권유 · 직업 카드 · 궁합) — SajuChartPanel 안에 박혀 있어 값으로는 못 뺀다.
//     권유 조각과 주소는 shims/paid-invite.tsx · shims/sajucow.ts(빈 대역), 남는 칸 머리는 styles.css가 숨긴다.
//   - Booting(익명 세션 기다리기)은 쓰지 않는다 — 세션은 App이 연다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import ErrorScreen from "@/app/error";
import { BestWorstDays } from "@/components/BestWorstDays";
import { BurstPreload } from "@/components/BurstPreload";
import { DaySheet, DayListButton, openDay } from "@/components/DaySheet";
import { GanjiGrid } from "@/components/GanjiGrid";
import { GanjiSheet } from "@/components/GanjiSheet";
import { GlyphSheet } from "@/components/GlyphSheet";
import { HappinessChart } from "@/components/HappinessChart";
import { HappyAnswer, InsightSeals, VersusAnswer } from "@/components/InsightSeals";
import { MeForecastChips } from "@/components/MeForecastChips";
import { MonthCalendar } from "@/components/MonthCalendar";
import { PageSkeleton } from "@/components/PageSkeleton";
import { SajuChartPanel } from "@/components/SajuChartPanel";
import { SajuNewDot } from "@/components/SajuNewDot";
import { SaveBurst } from "@/components/SaveBurst";
import { Sheet, SheetTrigger } from "@/components/Sheet";
import { StatsSummary } from "@/components/StatsSummary";
import { TrackOnMount } from "@/components/track/TrackOnMount";
import type { MeResponse } from "@/lib/toss/contract";
import { getMe, rememberHasProfile } from "../api/client";
import { navigate, useRefreshTick, useRoute } from "../router";

/** DaySheet가 듣는 "그 날의 낱장을 열어라" 이벤트 이름 (components/DaySheet.tsx OPEN_DAY — 밖으로 내놓지 않아 여기 한 번 더 적는다) */
const OPEN_DAY_EVENT = "day:open";

/**
 * 창구를 읽는다. 달을 넘기거나(?m=) 다시 읽을 때(refresh) 이미 그린 화면을 새 자료가 올 때까지 그대로 둔다 —
 * 웹에서 서버가 답할 때까지 앞 화면이 남아 있는 것과 같다(달력이 깜빡이지 않는다). 처음 읽기가 실패했을 때만 오류 화면.
 */
function useMe(m: string | null, d: string | null, saved: string | null) {
  const tick = useRefreshTick();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data: MeResponse | null; error: Error | null }>({ data: null, error: null });
  useEffect(() => {
    let alive = true;
    getMe({ m: m ?? undefined, d: d ?? undefined, saved: saved ?? undefined }).then(
      (data) => {
        if (alive) setState({ data, error: null });
      },
      (e: unknown) => {
        if (!alive) return;
        const error = e instanceof Error ? e : new Error(String(e));
        setState((cur) => {
          if (cur.data !== null) {
            console.warn("나 화면 다시 읽기 실패 — 그려 둔 화면을 그대로 둔다", error);
            return cur;
          }
          return { data: null, error };
        });
      },
    );
    return () => {
      alive = false;
    };
  }, [m, d, saved, tick, attempt]);
  return { ...state, retry: () => (setState({ data: null, error: null }), setAttempt((n) => n + 1)) };
}

export function Me() {
  const route = useRoute();
  const q = useMemo(() => new URLSearchParams(route.search), [route.search]);
  const cell = q.get("cell");
  const view = q.get("view");
  const savedParam = q.get("saved");
  const at = q.get("at");
  const { data, error, retry } = useMe(q.get("m"), q.get("d"), savedParam);

  // 생년월일이 없으면 먼저 받는다
  const needOnboarding = Boolean(data && !data.profile);
  useEffect(() => {
    if (!data) return;
    rememberHasProfile(Boolean(data.profile));
    if (needOnboarding) navigate("/onboarding?next=/me", "replace");
  }, [data, needOnboarding]);

  // 팡(SaveBurst)은 닫히면서 history.replaceState(null, "", 경로+검색)으로 주소의 saved · at 꼬리를 뗀다.
  // 이 판에서는 그 꼬리가 해시 안에 있고, 그대로 두면 해시(우리 주소)와 히스토리 깊이가 지워진다 —
  // 팡이 떠 있을 동안만 그 한 호출을 가로채 라우터로 같은 일을 한다(saved · at만 뗀다. 웹에서 Next가 주소를 따라가는 것과 같다).
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    if (!savedParam) return;
    const history = window.history;
    const original = history.replaceState;
    history.replaceState = function (state: unknown, unused: string, url?: string | URL | null) {
      if (state === null && typeof url === "string" && !url.includes("#")) {
        const next = new URLSearchParams(routeRef.current.search);
        next.delete("saved");
        next.delete("at");
        history.replaceState = original;
        const s = next.toString();
        navigate(`${routeRef.current.path}${s ? `?${s}` : ""}`, "replace", false);
        return;
      }
      original.call(history, state, unused, url);
    };
    return () => {
      history.replaceState = original;
    };
  }, [savedParam]);

  // 날짜 · 간지 낱장은 떠 있는 동안 진짜 검색 문자열(해시 앞)에 d · cell을 적는다(조각이 window.location을 직접 고친다).
  // 낱장 안의 링크로 화면을 떠나면 조각이 치우기 전에 사라지므로, 이 화면을 떠날 때 남은 것을 치운다.
  useEffect(
    () => () => {
      try {
        const url = new URL(window.location.href);
        const stale = ["d", "fd", "cell", "view"].filter((k) => url.searchParams.has(k));
        if (stale.length === 0) return;
        for (const k of stale) url.searchParams.delete(k);
        window.history.replaceState(window.history.state, "", url.toString());
      } catch {
        /* 주소를 못 고쳐도 화면은 그대로 */
      }
    },
    [],
  );

  // 낱장에 그릴 자료가 없는 날(최근 400개 밖의 옛 기록)을 누르면 DaySheet는 "/me?d=…"로 페이지를 옮긴다 — 정적 묶음에는 그런 경로가 없다.
  // 그 경우만 먼저 잡아, 달력을 그 달로 넘기고(자료를 다시 읽고) 그날 낱장을 연다.
  const me = data?.me ?? null;
  const known = useRef<(date: string) => boolean>(() => true);
  known.current = (date) => !me || me.records.some((r) => r.date === date) || Boolean(me.calendar.days[date]) || [...me.forecast.best, ...me.forecast.worst].some((c) => c.date === date);
  const wanted = useRef<string | null>(null);
  const today = data?.today ?? "";
  useLayoutEffect(() => {
    const guard = (e: Event) => {
      const date = (e as CustomEvent<string>).detail;
      if (typeof date !== "string" || known.current(date) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return;
      e.stopImmediatePropagation();
      wanted.current = date;
      navigate(`/me?m=${date.slice(0, 7)}`, "replace", false);
    };
    window.addEventListener(OPEN_DAY_EVENT, guard, true);
    return () => window.removeEventListener(OPEN_DAY_EVENT, guard, true);
  }, [today]);
  useEffect(() => {
    const date = wanted.current;
    if (!date || !me || !me.calendar.days[date]) return;
    wanted.current = null;
    openDay(date);
  }, [me]);

  if (error) return <ErrorScreen error={error} reset={retry} />;
  if (!data || !data.profile || !me) return <PageSkeleton title="나" cards={3} />;

  const { profile } = data;
  const { chart, insight, streak, forecast, calendar, grid, stats, records, saved } = me;
  // v3.14 Q6: 기본은 달력. 60갑자는 ?view=grid (칸 선택 ?cell=이 있으면 60갑자)
  const isCal = view !== "grid" && cell === null;
  // 팡은 주소에 saved가 있고, 서버가 그날 기록을 돌려줬을 때만
  const burst = savedParam && saved && saved.date === savedParam ? saved : null;
  const b = profile.birth;
  const powerMax = Math.max(1, ...chart.power.map((x) => x.pct));
  // 명세 47: 가장 행복했던 날(+ 작게 힘든 날)은 "나는 언제 행복했지?" 낱장 안으로 — 전체 기록의 하루씩
  const dayCards = <BestWorstDays best={me.bestDay} worst={me.worstDay} />;

  return (
    <main className="flex flex-col gap-6">
      <TrackOnMount event="stats_view" props={{ view: isCal ? "calendar" : "grid" }} />
      {/* 저장 완료 "팡" — 방금 저장하고 온 한 번. 닫히면 아래 #me-records(달력 · 그래프)로 내려간다 (SaveBurst) */}
      {burst && <BurstPreload cardSrc={burst.cardSrc} />}
      {burst && <TrackOnMount event="diary_saved" props={{ when: burst.whenKind }} once={`saved:${burst.date}|${at ?? ""}`} />}
      {burst && (
        <SaveBurst
          ganjiKo={burst.ganjiKo}
          ganjiHanja={burst.ganjiHanja}
          cardSrc={burst.cardSrc}
          recentHappiness={burst.recentHappiness}
          happiness={burst.happiness}
          when={burst.when}
          signature={`${burst.date}|${at ?? ""}|${burst.signatureTail}`}
        />
      )}
      <header className="relative flex flex-col items-center pt-2">
        {/* 설정: 알림 · 생년월일 · 기록 지우기 (screens/Settings.tsx) */}
        <Link href="/settings" prefetch={true} className="tap absolute -top-3 right-0 text-sm text-muted underline underline-offset-4">
          설정
        </Link>
        {/* 제목 자리 = 내 카드: 폭 54%, 이 화면의 그림 하나 */}
        <img src={profile.cardSrc} alt={`내 카드 ${profile.dayGanjiKo}`} width={1080} height={1080} className="h-auto w-[54%] max-w-[220px]" />
        <h1 className="mt-3 font-serif text-[20px] leading-snug">
          {profile.name !== "손님" ? <>{profile.name}의 카드, </> : <>나의 카드, </>}
          <span className="text-ganji">{profile.dayGanjiKo}</span>
        </h1>
        {/* 명세 47: 기록 한 줄 */}
        <p className="me-line mt-2">
          {insight.open ? (
            <>
              <span>이번 달 {me.habitThisMonth}일 기록</span>
              {streak.current > 1 && <span>{streak.current}일째</span>}
            </>
          ) : (
            <span>
              {insight.unlockDays}일까지 {insight.left}일 남았어요
            </span>
          )}
        </p>
      </header>

      {/* 명세 48 내 사주 접힌 줄: 중심 · 힘 두 줄 + 오른쪽에 다섯 힘 막대 맛보기. 줄 전체가 버튼, 누르면 만세력 낱장 */}
      <SheetTrigger id="saju" target="sheet-saju" className="saju-line card-light card-paper">
        <span className="saju-line__head">
          <span className="saju-line__title">내 사주</span>
          <span className="saju-line__more">
            <SajuNewDot sheetId="sheet-saju" />
            내 사주 그림 보기
          </span>
        </span>
        <span className="saju-line__body">
          <span className="saju-line__rows">
            <span className="saju-line__row">
              <span className="saju-line__k">중심</span>
              <span className="saju-line__v">{chart.center.centerPlain.split(" — ")[0]}</span>
            </span>
            <span className="saju-line__row">
              <span className="saju-line__k">힘</span>
              <span className="saju-line__v">{chart.center.strengthPlain}</span>
            </span>
          </span>
          <span className="saju-line__mini" aria-hidden>
            {chart.power.map((p) => (
              <span key={p.el} className="saju-line__bar" data-el={p.el} data-zero={p.pct === 0 ? "" : undefined} style={{ "--h": p.pct / powerMax } as CSSProperties} />
            ))}
          </span>
        </span>
      </SheetTrigger>

      <section id="me-records" className="me-sep me-sep--wide flex flex-col gap-4">
        {/* 명세 47 칩 둘: 앞으로 30일의 가장 좋을 날 · 조심할 날 — 누르면 아래 달력이 그 달로 넘어가 그 칸이 골라진다 */}
        <MeForecastChips best={forecast.best[0] ?? null} worst={forecast.worst[0] ?? null} />
        <div>
          <nav className="view-switch" aria-label="보기">
            <Link href="/me" scroll={false} aria-current={isCal ? "page" : undefined} className="view-switch__item" data-icon="calendar">
              달력
            </Link>
            <Link href="/me?view=grid" scroll={false} aria-current={isCal ? undefined : "page"} className="view-switch__item" data-icon="grid">
              60갑자
            </Link>
          </nav>
        </div>
        {isCal ? (
          <MonthCalendar cal={calendar.month} days={calendar.days} today={data.today} forecast={forecast.marks} />
        ) : (
          <>
            {/* 명세 47: 모은 카드 수는 머리에서 격자 보기 머리로 */}
            <dl className="kv">
              <div className="kv__row">
                <dt>모은 카드</dt>
                <dd>
                  {grid.filled} / 60장
                  <span className="kv__bar" aria-hidden>
                    <span style={{ width: `${(grid.filled / 60) * 100}%` }} />
                  </span>
                  {/* 명세 51: 60갑자 보기에도 전체 목록으로 가는 글자 버튼 */}
                  <DayListButton />
                </dd>
              </div>
            </dl>
            <GanjiGrid cells={grid.cells} selected={null} todayIndex={grid.todayIndex} basePath="/me?view=grid" />
          </>
        )}
        {/* 명세 47 물음 인장 둘: 기록 7일부터 열린다. 누르면 답 낱장 */}
        <InsightSeals open={insight.open} left={insight.left} />
        {/* 기록 0일 = 첫 기록 카드, 그 뒤 = 접힌 "자세한 통계" 서랍 하나 */}
        <StatsSummary
          h={stats.highlights}
          fitPercent={stats.fitPercent}
          stems={stats.stems}
          branches={stats.branches}
          elements={stats.elements}
          moods={stats.moods}
          streak={streak}
          chart={<HappinessChart series={stats.series} yearSeries={stats.yearSeries} emptyArt={profile.characterSrc} />}
          chartReady={stats.chartReady}
          unlock={stats.unlock}
          accuracy={stats.accuracy}
          writeHref="/write"
        />
      </section>

      {/* ── 낱장들 (명세 47): 같은 틀(Sheet). 한 번에 하나만 열린다 ── */}
      {/* 만세력 낱장: 명식 → 생년월일 → 다섯 힘 · 균형 · 풀이 낱말 · 신살 · 12운성 · 대운. (끝의 "사주카우에서 더 보기" 칸은 이 판에서 숨긴다 — 머리말) */}
      <Sheet id="sheet-saju" name="saju" title="만세력" initialOpen={q.get("saju") === "open"}>
        <SajuChartPanel
          chart={chart}
          ganjiKo={profile.dayGanjiKo}
          faceSrc={profile.faceSrc}
          open={false}
          birth={
            <p className="saju-sheet__birth flex items-center justify-between text-sm text-muted">
              <span>
                {b.calendar === "lunar" ? "음력" : "양력"} {b.birthYear}.{b.birthMonth}.{b.birthDay}
                {b.birthHour !== null ? ` ${String(b.birthHour).padStart(2, "0")}:${String(b.birthMinute).padStart(2, "0")}` : " 시간 모름"}
              </span>
              <Link href="/onboarding?next=/me" className="tap underline underline-offset-4">
                고치기
              </Link>
            </p>
          }
        />
      </Sheet>
      {/* 글자 낱장(명세 52): "글자별 내 행복도"의 막대 칸을 누르면 뜬다 */}
      <GlyphSheet
        glyphs={[
          ...stats.stems.map((x) => ({ id: `stem:${x.ko}`, kind: "stem" as const, name: x.ko, n: x.n, mean: x.mean })),
          ...stats.branches.map((x) => ({ id: `branch:${x.ko}`, kind: "branch" as const, name: x.ko, n: x.n, mean: x.mean })),
          ...stats.elements.map((x) => ({ id: `element:${x.key}`, kind: "element" as const, name: x.key, n: x.n, mean: x.mean })),
        ]}
        states={me.glyphStates}
        records={records}
        today={data.today}
      />
      {/* 간지 낱장(명세 51): 60갑자 칸을 누르면 뜬다 */}
      <GanjiSheet cells={grid.cells.map((c) => ({ index: c.index, ko: c.ko, n: c.n, mean: c.mean }))} records={records} todayIndex={grid.todayIndex} today={data.today} />
      {/* 날짜 낱장과 전체 목록(명세 50): 달력 칸 · 두 날 · 예상의 날 줄 · 목록 어디서 누르든 같은 낱장 */}
      <DaySheet records={records} days={calendar.days} forecast={forecast.marks} forecastCards={{ best: forecast.best, worst: forecast.worst }} today={data.today} />
      {/* 물음 인장의 답 낱장 둘 — 인장이 열렸을 때만 그린다 */}
      {insight.open && (
        <Sheet id="sheet-happy" name="happy" title="나는 언제 행복했지?">
          <HappyAnswer happy={me.happy} days={dayCards} chart={<HappinessChart series={stats.series} variant="happy" emptyArt={profile.characterSrc} />} />
        </Sheet>
      )}
      {insight.open && (
        <Sheet id="sheet-versus" name="versus" title="예상은 맞았을까?">
          <VersusAnswer versus={me.versus} />
        </Sheet>
      )}
    </main>
  );
}
