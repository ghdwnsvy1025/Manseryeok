// 쓰기 화면 ← apps/diary/src/app/write/page.tsx + EntryForm(고치지 않고 그대로). 자료 읽기는 getEntry(date)로.
import { useEffect } from "react";
import Link from "next/link";
import ErrorScreen from "@/app/error";
import { EntryForm } from "@/app/write/EntryForm";
import { NightCarryDialog } from "@/components/NightCarryDialog";
import { PageSkeleton } from "@/components/PageSkeleton";
import { WritePreload } from "@/components/WritePreload";
import { EARLIEST_ENTRY_DATE } from "@/lib/entry";
import { ApiError, getEntry, knownHasProfile } from "../api/client";
import { navigate, useRoute } from "../router";
import { useLoad } from "./useLoad";

export function Write() {
  const route = useRoute();
  const requested = new URLSearchParams(route.search).get("date") || undefined;
  const hasProfile = knownHasProfile();
  const { data, error, retry } = useLoad(() => getEntry(requested), `write:${requested ?? ""}`);

  // 생년월일이 없으면 먼저 받는다 (오늘 화면과 같은 규칙)
  useEffect(() => {
    if (!hasProfile) navigate(`/onboarding?next=${encodeURIComponent(route.href)}`, "replace");
  }, [hasProfile, route.href]);

  // 기기가 기억한 값과 달리 서버에 생년월일이 없으면 서버가 409로 답한다 — 온보딩으로
  const noProfile = error instanceof ApiError && error.status === 409;
  useEffect(() => {
    if (noProfile) navigate(`/onboarding?next=${encodeURIComponent(route.href)}`, "replace");
  }, [noProfile, route.href]);

  if (error && !noProfile) return <ErrorScreen error={error} reset={retry} />;
  if (!data || !hasProfile) return <PageSkeleton title="오늘 하루" cards={1} />;

  const { date, dateLabel } = data;
  const existing = data.entry;
  // 잘못됐거나 미래·2020년 이전 날짜를 달라고 했으면 서버가 오늘로 연다 — 달라고 한 날과 다르면 한 줄 알린다
  const adjusted = Boolean(requested) && requested !== date;
  const carried = data.when === "last_night";
  const isToday = data.when === "today";
  // 새벽에 어제로 열렸을 때 "오늘"은 그 다음 날이다
  const todayHref = data.nextDate ? `/write?date=${data.nextDate}` : "/write";
  const prev = date > EARLIEST_ENTRY_DATE ? `/write?date=${data.prevDate}` : null;
  const next = data.nextDate ? `/write?date=${data.nextDate}` : null;

  return (
    <main>
      {/* 새벽 0~4시 어제로 열렸으면 "어제 일기를 쓸까요?" 한 번 묻는다 */}
      {carried && <NightCarryDialog date={date} label={dateLabel} todayHref={todayHref} />}
      <header className="mb-5">
        {existing && <p className="text-sm text-muted">기록 고치기</p>}
        {adjusted && <p className="text-sm text-muted">그 날짜는 쓸 수 없어 오늘 날짜로 열었어요</p>}
        {carried && (
          <p className="night-carry text-sm">
            어젯밤({dateLabel}) 기록으로 남겨요{" "}
            <Link href={todayHref} className="underline underline-offset-4">
              오늘로 바꾸기
            </Link>
          </p>
        )}
        <h1 className="mt-1 font-serif text-[26px] leading-snug">
          {dateLabel} <span className="text-ganji">{data.ganjiKo}일</span>, {isToday ? "오늘" : carried ? "어젯밤" : "그날"} 하루
        </h1>
        {/* 날짜 앞뒤 이동. 없는 쪽은 자리만 비운다 */}
        <nav aria-label="다른 날" className="mt-2 flex items-center justify-between text-sm text-muted">
          {prev ? (
            <Link href={prev} className="underline underline-offset-4">
              ‹ 어제
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={next} className="underline underline-offset-4">
              내일 ›
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </header>
      <WritePreload />
      <EntryForm
        // 날짜가 바뀌면 폼 상태를 새로 — 앞 날짜의 값이 남아 다른 날 기록을 덮어쓰지 않게 (원래 화면과 같다)
        key={date}
        date={date}
        when={data.when}
        // 저장 뒤 팡(SaveBurst)은 나 화면에서 뜬다 — 이 판에는 아직 없어 미리 받을 그림도 없다
        warmAssets={[]}
        notePlaceholder={isToday ? "오늘 기억하고 싶은 일 하나" : carried ? "어젯밤까지의 하루, 기억하고 싶은 일 하나" : "그날 기억하고 싶은 일 하나"}
        initial={existing ? { happiness: existing.happiness, areas: null, states: existing.states ?? null, moods: existing.moods, note: existing.note ?? "", tomorrowNote: existing.tomorrowNote ?? "" } : null}
      />
    </main>
  );
}
