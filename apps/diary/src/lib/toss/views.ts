// DB 행 → 약속(contract.ts)의 화면용 모양. 순수 함수.
import { characterOf } from "../character";
import type { EntryRow, SajuProfileRow } from "../db";
import type { EntryView, ProfileView } from "./contract";

export function profileViewOf(row: Pick<SajuProfileRow, "name" | "gender" | "calendar" | "is_leap_month" | "birth_year" | "birth_month" | "birth_day" | "birth_hour" | "birth_minute" | "city" | "pillars">): ProfileView {
  const me = characterOf(row.pillars);
  return {
    name: row.name,
    dayGanjiKo: row.pillars.day.ko,
    dayGanjiHanja: `${row.pillars.day.stem}${row.pillars.day.branch}`,
    cardSrc: me.cardSrc,
    faceSrc: me.faceSrc,
    characterSrc: me.characterSrc,
    birth: {
      gender: row.gender,
      calendar: row.calendar,
      isLeapMonth: row.is_leap_month,
      birthYear: row.birth_year,
      birthMonth: row.birth_month,
      birthDay: row.birth_day,
      birthHour: row.birth_hour,
      birthMinute: row.birth_minute,
      city: row.city,
    },
  };
}

export function entryViewOf(row: Pick<EntryRow, "entry_date" | "happiness" | "moods" | "note" | "states" | "tomorrow_note" | "diary">): EntryView {
  return {
    date: row.entry_date,
    happiness: row.happiness,
    moods: row.moods ?? [],
    note: row.note ?? null,
    states: row.states ?? null,
    tomorrowNote: row.tomorrow_note ?? null,
    diary: row.diary ?? null,
  };
}
