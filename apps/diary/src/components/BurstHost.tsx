"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { burstSnapshot, closeSaveBurst, landSaveBurst, subscribeBurst, type BurstBase, type BurstExtra, type BurstState } from "@/lib/burst";
import { track } from "@/lib/analytics";
import { SaveBurst } from "./SaveBurst";

/**
 * 저장 팡을 화면 밖에서 그린다 (명세 68, lib/burst.ts). 웹 app/layout.tsx · 토스 App.tsx에 하나씩.
 * 쓰기 → 나로 넘어가도 이 조각은 그대로라 팡이 끊기지 않는다.
 */
export function BurstHost() {
  const s = useSyncExternalStore(subscribeBurst, burstSnapshot, () => null);
  // 명세 69: 줄이 다 찬 저장 — 이용 기록 한 번(축하 자체는 가게가 그 줄 · 그날에 한 번만 켠다)
  const trackedRow = useRef<number | null>(null);
  const row = s?.extra?.row ?? null;
  useEffect(() => {
    if (!s || !s.celebrateRow || !row || trackedRow.current === s.id) return;
    trackedRow.current = s.id;
    track("album_row_done", { row: row.row + 1, rows_done: row.rowsDone });
    // 명세 72: 그 줄로 판(60칸)이 다 찼으면 한 번 더
    if (row.boardDone) track("album_full", { round: row.round ?? 1 });
  }, [s, row]);
  // 명세 70: 절기 도장을 받은 저장 — 이용 기록 한 번(이름표에 "day"가 들어가면 이용 기록이 지우므로 count)
  const trackedTerm = useRef<number | null>(null);
  const term = s?.extra?.term ?? null;
  useEffect(() => {
    if (!s || !s.celebrateTerm || !term || trackedTerm.current === s.id) return;
    trackedTerm.current = s.id;
    track("jeolgi_stamp_done", { term: term.name, count: term.count });
  }, [s, term]);
  // 명세 71: 행사 날(입춘 · 설날) 도장 — 이용 기록 한 번
  const trackedEvent = useRef<number | null>(null);
  const event = s?.extra?.event ?? null;
  useEffect(() => {
    if (!s || !s.celebrateEvent || !event || trackedEvent.current === s.id) return;
    trackedEvent.current = s.id;
    track("event_stamp_done", { event: event.key });
  }, [s, event]);
  if (!s || s.closed) return null;
  return (
    <SaveBurst
      key={s.id}
      ganjiKo={s.base.ganjiKo}
      ganjiHanja={s.base.ganjiHanja}
      cardSrc={s.base.cardSrc}
      happiness={s.base.happiness}
      when={s.base.when}
      unlockLeft={s.extra?.unlockLeft}
      recentHappiness={s.extra?.recentHappiness ?? []}
      row={row}
      celebrateRow={s.celebrateRow}
      term={term}
      celebrateTerm={s.celebrateTerm}
      event={event}
      celebrateEvent={s.celebrateEvent}
      waiting={!s.extra}
      signature={`host:${s.at}:${s.id}`}
      onClose={() => closeSaveBurst(s.id)}
    />
  );
}

/** 웹 나 화면: 팡이 닫히면 주소의 saved · at 꼬리를 떼고 달력 · 그래프 묶음(#me-records)을 위로 (전에 SaveBurst가 하던 일) */
export function scrollToRecordsAfterBurst(): void {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("saved") || url.searchParams.has("at")) {
      url.searchParams.delete("saved");
      url.searchParams.delete("at");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  } catch {
    /* 주소를 못 고쳐도 화면은 닫힌다 */
  }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("me-records")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

/**
 * 나 화면(웹 me/page.tsx · 토스 screens/Me.tsx): 서버 답이 오면 팡의 늦은 줄을 채우고(방금 연 팡이 없으면 연다),
 * 그 팡이 닫히면 onClosed를 한 번 부른다 — 이 화면에 오기 전에 이미 닫혔으면 오자마자 부른다.
 * signature = 그 저장 하나의 열쇠(날짜 · 시각 · 내용) — 새로고침에 다시 뜨지 않게
 */
export function BurstLanding({ base, extra, signature, onClosed = scrollToRecordsAfterBurst }: { base: BurstBase; extra: BurstExtra; signature: string; onClosed?: () => void }) {
  const s = useSyncExternalStore(subscribeBurst, burstSnapshot, () => null);
  const landed = useRef<string | null>(null);
  const handled = useRef<number | null>(null);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const baseRef = useRef(base);
  baseRef.current = base;
  const extraRef = useRef(extra);
  extraRef.current = extra;

  useEffect(() => {
    if (landed.current === signature) return;
    landed.current = signature;
    landSaveBurst(baseRef.current, extraRef.current, signature);
  }, [signature]);

  useEffect(() => {
    if (!isClosedFor(s, base.date) || handled.current === s!.id) return;
    handled.current = s!.id;
    onClosedRef.current();
  }, [s, base.date]);

  return null;
}

function isClosedFor(s: BurstState | null, date: string): boolean {
  return s !== null && s.closed && s.base.date === date;
}
