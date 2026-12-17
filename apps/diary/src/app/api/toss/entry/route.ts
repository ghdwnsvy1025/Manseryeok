// GET·PUT·DELETE /api/toss/entry — 쓰기 화면 (약속: src/lib/toss/contract.ts).
// GET은 src/app/write/page.tsx, PUT은 saveEntryAction, DELETE는 deleteEntryAction(src/app/actions.ts)과 같은 규칙.
// user_id로 거르는 것을 확인한 db 함수: getEntry, getSajuProfile, listEntriesForStats, countEntries, deleteEntry (모두 .eq user_id),
// saveEntry(upsert — user_id 행만, onConflict user_id,entry_date).
import { countEntries, deleteEntry, getEntry, getSajuProfile, listEntriesForStats, saveEntry } from "@/lib/db";
import { validateEntry, validateEntryDate } from "@/lib/entry";
import { dayGanji } from "@/lib/ganji";
import { addDays, formatKoreanDate, hourKST, todayKST } from "@/lib/time";
import type { EntryGetResponse, EntrySaveResponse } from "@/lib/toss/contract";
import { TossHttpError } from "@/lib/toss/errors";
import { authed, json, noContent, preflight, readJson } from "@/lib/toss/http";
import { entryViewOf } from "@/lib/toss/views";
import { NIGHT_CUTOFF_HOUR, nightCarryDate, resolveWriteDate } from "@/lib/writeNav";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const GET = authed(async ({ request, userId, admin }) => {
  const requested = new URL(request.url).searchParams.get("date");
  const today = todayKST();
  // 잘못됐거나 미래·2020년 이전 날짜면 오늘로 연다 (쓰기 화면과 같다 — 응답의 date가 실제로 열린 날)
  let date = resolveWriteDate(requested, today).date;
  let carried = false;
  // 새벽 4시 전, 날짜 없이 열었으면 "어젯밤" (어제 기록이 아직 없을 때만)
  if (!requested && hourKST() < NIGHT_CUTOFF_HOUR) {
    const y = await getEntry(admin, userId, addDays(today, -1));
    const carry = nightCarryDate(today, hourKST(), Boolean(y));
    if (carry) {
      date = carry;
      carried = true;
    }
  }
  const [existing, profile] = await Promise.all([getEntry(admin, userId, date), getSajuProfile(admin, userId)]);
  // 쓰기 화면은 생년월일이 없으면 온보딩으로 보낸다 — 여기서는 409
  if (!profile) throw new TossHttpError(409, "생년월일을 먼저 알려 주세요.");

  return json<EntryGetResponse>(request, {
    date,
    dateLabel: formatKoreanDate(date).replace(/\s*\S+요일$/, ""),
    ganjiKo: dayGanji(date).ko,
    when: date === today ? "today" : carried ? "last_night" : "past",
    entry: existing ? entryViewOf(existing) : null,
    prevDate: addDays(date, -1),
    nextDate: date < today ? addDays(date, 1) : null,
  });
});

export const PUT = authed(async ({ request, userId, admin }) => {
  const body = await readJson(request);
  // 영역·약속은 보내지 않는다 = 지난 값을 그대로 둔다 (saveEntry가 areas null · promise undefined이면 그 열을 건드리지 않는다)
  const checked = validateEntry({
    entryDate: body.entryDate,
    happiness: body.happiness,
    moods: body.moods,
    note: body.note,
    states: body.states,
    tomorrowNote: body.tomorrowNote,
    // 명세 77: 일기 — 안 보낸 옛 묶음이면 undefined라 지난 값을 그대로 둔다
    diary: body.diary,
  });
  if (!checked.ok) throw new TossHttpError(400, checked.error);
  const input = checked.value;
  const ganji = dayGanji(input.entryDate);

  // 저장 전의 기록으로 센다: 이 일진 카드를 전에 만난 적이 있는지, 같은 날을 고치는 것인지
  const before = await listEntriesForStats(admin, userId);
  const sameBefore = before.filter((e) => e.day_ganji_index === ganji.index);
  const editing = before.some((e) => e.entry_date === input.entryDate);

  await saveEntry(admin, userId, input, ganji);

  const [saved, total] = await Promise.all([getEntry(admin, userId, input.entryDate), countEntries(admin, userId)]);
  if (!saved) throw new Error("저장한 기록을 다시 읽지 못했다");
  return json<EntrySaveResponse>(request, {
    entry: entryViewOf(saved),
    ganjiKo: ganji.ko,
    sameGanjiTimes: sameBefore.length + (editing ? 0 : 1),
    firstMeet: sameBefore.length === 0,
    total,
  });
});

export const DELETE = authed(async ({ request, userId, admin }) => {
  const checked = validateEntryDate(new URL(request.url).searchParams.get("date"));
  if (!checked.ok) throw new TossHttpError(400, checked.error, "date");
  await deleteEntry(admin, userId, checked.value);
  return noContent(request);
});
