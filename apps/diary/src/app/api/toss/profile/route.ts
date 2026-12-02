// GET·PUT /api/toss/profile — 내 사주 요약 읽기, 생년월일 저장 (약속: src/lib/toss/contract.ts).
// PUT은 saveProfileAction(src/app/actions.ts)과 같은 검증: validateProfile → computeProfile → saveSajuProfile.
// user_id로 거르는 것을 확인한 db 함수: getSajuProfile(.eq user_id, 지연 갱신 update도 .eq user_id), saveSajuProfile(upsert — user_id 행만, onConflict user_id).
import { getSajuProfile, saveSajuProfile } from "@/lib/db";
import { COMPUTE_ERROR, computeProfile, validateProfile } from "@/lib/profile";
import type { ProfileResponse } from "@/lib/toss/contract";
import { TossHttpError } from "@/lib/toss/errors";
import { authed, json, preflight, readJson } from "@/lib/toss/http";
import { profileViewOf } from "@/lib/toss/views";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const GET = authed(async ({ request, userId, admin }) => {
  const profile = await getSajuProfile(admin, userId);
  if (!profile) throw new TossHttpError(404, "아직 생년월일이 없어요.");
  return json<ProfileResponse>(request, profileViewOf(profile));
});

const blank = (v: unknown): boolean => v === undefined || v === null || v === "";

export const PUT = authed(async ({ request, userId, admin }) => {
  const body = await readJson(request);
  // 익명 사용자처럼 이름을 묻지 않아도 된다 → "손님"
  const typedName = typeof body.name === "string" ? body.name.trim() : "";
  const checked = validateProfile({
    name: typedName || "손님",
    gender: body.gender,
    calendar: body.calendar,
    // 폼은 체크박스("on")로, JSON은 true로 보낸다 — 둘 다 받는다
    isLeapMonth: body.isLeapMonth === true || body.isLeapMonth === "on" || body.isLeapMonth === "true",
    birthYear: body.birthYear,
    birthMonth: body.birthMonth,
    birthDay: body.birthDay,
    // 약속: 시각을 모르면 시·분을 둘 다 비운다 (폼의 "몰라요" 체크와 같다). 하나만 비우면 시각 오류로 걸린다
    timeUnknown: blank(body.birthHour) && blank(body.birthMinute),
    birthHour: body.birthHour,
    birthMinute: blank(body.birthMinute) ? undefined : body.birthMinute,
    // 도시를 안 보내면 서울 (온보딩 폼의 기본값)
    city: blank(body.city) ? "seoul" : body.city,
  });
  if (!checked.ok) throw new TossHttpError(400, checked.error, checked.field);

  const computed = computeProfile(checked.value);
  if (!computed.ok) {
    // 엔진 문구는 그대로 내보내지 않는다
    console.error("[toss] 사주 계산 실패", computed.error);
    throw new TossHttpError(400, COMPUTE_ERROR, "date");
  }
  await saveSajuProfile(admin, userId, checked.value, computed.value);

  const v = checked.value;
  return json<ProfileResponse>(
    request,
    profileViewOf({
      name: v.name,
      gender: v.gender,
      calendar: v.calendar,
      is_leap_month: v.isLeapMonth,
      birth_year: v.birthYear,
      birth_month: v.birthMonth,
      birth_day: v.birthDay,
      birth_hour: v.birthHour,
      birth_minute: v.birthMinute,
      city: v.city,
      pillars: computed.value.pillars,
    }),
  );
});
