"use client";
// 달력 앞날 낱장 (명세 57 → 66: 토스판 screens/FutureDaySheet.tsx에서 옮겨 왔다 — 웹과 토스가 같이 쓴다).
// 표시 없는 앞날 칸을 누르면 뜬다(좋을 날 표시가 있는 칸은 날짜 낱장 DaySheet가 그대로 맡는다). 여는 쪽은 MonthCalendar(openFutureDay).
// 틀은 나 탭 낱장(Sheet) 그대로 — 열림 · 닫힘 · 포커스 동작을 바꾸지 않는다. 안에는 그날의 간지 얼굴과 한 줄뿐:
// 좋다 · 나쁘다, 점수, 높낮이 그림은 넣지 않는다(주인: 운을 높낮이로 보여 주지 않기). 서버에 묻지 않는다 — 일진은 날짜만으로 정해진다.
import { useEffect, useMemo, useState } from "react";
import { Sheet, openSheet } from "@/components/Sheet";
import { characterOfGanji } from "@/lib/character";
import { dayGanji } from "@/lib/ganji";

const SHEET_ID = "sheet-future-day";
const OPEN_FUTURE_DAY = "future-day:open";
const DOW = ["일", "월", "화", "수", "목", "금", "토"];

/** 그 앞날의 낱장을 연다 (MonthCalendar의 표시 없는 앞날 칸이 부른다) */
export function openFutureDay(date: string): void {
  window.dispatchEvent(new CustomEvent(OPEN_FUTURE_DAY, { detail: date }));
}

export function FutureDaySheet() {
  const [asked, setAsked] = useState<{ date: string; n: number } | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const date = (e as CustomEvent<string>).detail;
      if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) setAsked((cur) => ({ date, n: (cur?.n ?? 0) + 1 }));
    };
    window.addEventListener(OPEN_FUTURE_DAY, onOpen);
    return () => window.removeEventListener(OPEN_FUTURE_DAY, onOpen);
  }, []);

  // 제목이 그려진 뒤에 연다. 다른 낱장이 떠 있으면 걷는다(DaySheet와 같은 규칙)
  useEffect(() => {
    if (!asked) return;
    const dialog = document.getElementById(SHEET_ID) as HTMLDialogElement | null;
    if (!dialog || dialog.open) return;
    document.querySelectorAll<HTMLDialogElement>("dialog.sheet[open]").forEach((o) => o !== dialog && o.close());
    openSheet(SHEET_ID);
  }, [asked]);

  const day = useMemo(() => {
    if (!asked) return null;
    try {
      const g = dayGanji(asked.date);
      const date = asked.date;
      return {
        label: `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 ${DOW[new Date(`${date}T00:00:00Z`).getUTCDay()]}요일`,
        ko: g.ko,
        hanja: g.hanja,
        faceSrc: characterOfGanji(g.ko).faceSrc,
      };
    } catch {
      return null;
    }
  }, [asked]);

  return (
    <Sheet id={SHEET_ID} name="day" title={day ? `${day.label} ${day.ko}일` : "날짜"}>
      {day && (
        <div className="future-day">
          <img src={day.faceSrc} alt="" width={96} height={96} className="ganji-sheet__face" />
          <p className="future-day__name">
            {day.ko}일 카드 <span>{day.hanja}</span>
          </p>
          <p className="future-day__line">아직 오지 않은 날이에요. 그날 아침에 운세가 열리고, 밤에 기록할 수 있어요.</p>
        </div>
      )}
    </Sheet>
  );
}
