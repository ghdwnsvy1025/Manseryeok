// apps/diary/src/app/actions.ts(서버 액션) 자리. 가져다 쓴 조각(EntryForm · ProfileForm · VoteButtons · FortunePending · DeleteEntryButton)이
// 부르는 이름과 서명을 그대로 두고, 안에서는 우리 서버의 창구(api/client.ts)를 부른다. 원래 액션이 하던 redirect는 라우터 이동으로 바꾼다.
// 입력 검증은 서버가 한다(같은 글귀를 400으로 돌려준다) — 여기서는 FormData를 약속의 요청 모양으로 옮기기만 한다.
import type { EntrySaveRequest, ProfileRequest } from "@/lib/toss/contract";
import { STATE_AXES, type StateLevel, type States } from "@/lib/entry";
import { validateName, type ProfileField } from "@/lib/profile";
import { ApiError, clearSession, deleteAccount, deleteEntry, getFortuneStatus, getProfile, saveEntry, saveProfile, vote } from "../api/client";
import { navigate, refresh } from "../router";

export interface FormState {
  error: string | null;
  field?: ProfileField;
  /** 원래 폼의 Google 연결용 — 이 판에서는 쓰지 않는다(타입만 맞춘다) */
  then?: "google";
}

const SAVE_FAILED = "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.";
const PROFILE_FIELDS: readonly string[] = ["name", "calendar", "date", "time", "city", "gender"];

const str = (v: FormDataEntryValue | null): string => (typeof v === "string" ? v : "");
const strs = (vs: FormDataEntryValue[]): string[] => vs.filter((v): v is string => typeof v === "string");

function toFormState(e: unknown): FormState {
  if (e instanceof ApiError) {
    const field = e.field && PROFILE_FIELDS.includes(e.field) ? (e.field as ProfileField) : undefined;
    return { error: e.message, ...(field ? { field } : {}) };
  }
  console.error(e);
  return { error: SAVE_FAILED };
}

// ---------- 방금 저장했는가 (오늘 화면의 "저장했어요" 한 줄) ----------
let justSaved: { date: string; at: number } | null = null;
/** 그 날짜의 기록을 방금(15초 안에) 저장했는가. 화면을 그리는 중에 여러 번 물어도 값이 바뀌지 않게 지우지 않고 시간으로 끝낸다 */
export function savedJustNow(date: string): boolean {
  return justSaved !== null && justSaved.date === date && Date.now() - justSaved.at < 15_000;
}

// ---------- 운세 ----------
/** FortunePending이 3초마다 묻는다 */
export async function fortuneReadyAction(date: string, fingerprint: string): Promise<"ready" | "pending"> {
  const res = await getFortuneStatus(date, fingerprint);
  return res.status === "ready" ? "ready" : "pending";
}

/** VoteButtons: date · vote(1 | -1 | 0) · reason(선택) */
export async function fortuneVoteAction(form: FormData): Promise<void> {
  const date = str(form.get("date"));
  const v = Number(form.get("vote"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (v !== 1 && v !== -1 && v !== 0)) return;
  const reason = form.get("reason");
  try {
    await vote({ date, vote: v, ...(reason === null ? {} : { reason: str(reason) }) });
  } catch (e) {
    // 버튼은 이미 낙관적으로 바뀌었다 — 원래 액션처럼 조용히 넘긴다
    console.error("운세 투표 저장 실패", e);
  }
}

// ---------- 기록 ----------
/** EntryForm의 폼 필드: entryDate, happiness, state_<축>, state_tags(여러 개), moods(여러 개), note, tomorrow_note */
export async function saveEntryAction(_prev: FormState, form: FormData): Promise<FormState> {
  const states: States = {};
  for (const a of STATE_AXES) {
    const n = Number(form.get(`state_${a.key}`));
    if (n === 1 || n === 2 || n === 3) states[a.key] = n as StateLevel;
  }
  const tags = strs(form.getAll("state_tags"));
  if (tags.length) states.tags = tags;
  const req: EntrySaveRequest = {
    entryDate: str(form.get("entryDate")),
    // 행복도를 안 고르면 EntryForm이 먼저 막는다 — 그래도 비어 오면 서버가 "행복도를 먼저 골라 주세요"로 답한다
    happiness: Number(form.get("happiness") ?? Number.NaN),
    moods: strs(form.getAll("moods")),
    states: Object.keys(states).length ? states : null,
    note: str(form.get("note")),
    tomorrowNote: str(form.get("tomorrow_note")),
  };
  let savedDate: string;
  try {
    const res = await saveEntry(req);
    savedDate = res.entry.date;
    justSaved = { date: savedDate, at: Date.now() };
  } catch (e) {
    return toFormState(e);
  }
  // 원래 액션과 같다: 나 탭으로 가서 팡을 띄운다 (/me?d=날짜&saved=날짜&at=시각 — screens/Me.tsx)
  navigate(`/me?d=${savedDate}&saved=${savedDate}&at=${Date.now()}`);
  return { error: null };
}

/** DeleteEntryButton: <form action>의 date */
export async function deleteEntryAction(form: FormData): Promise<void> {
  const date = str(form.get("date"));
  try {
    await deleteEntry(date);
  } catch (e) {
    console.error("기록 지우기 실패", e);
    return;
  }
  // 원래 액션과 같다: 지우면 나 탭(달력)으로
  navigate("/me");
}

// ---------- 생년월일 ----------
/** ProfileForm의 폼 필드: name?, calendar, isLeapMonth?, birthYear·Month·Day, timeUnknown?, birthHour?, birthMinute?, city, gender */
export async function saveProfileAction(_prev: FormState, form: FormData): Promise<FormState> {
  const timeUnknown = form.get("timeUnknown") === "on";
  const name = str(form.get("name")).trim();
  // 약속의 요청에는 "시각 모름" 칸이 없고 "시·분을 둘 다 비우면 모름"이다. 그래서 "알아요"를 고르고 시를 비운 경우는
  // 서버가 가려낼 수 없다 — 여기서 원래 검증(lib/profile.ts validateProfile)과 같은 글귀로 먼저 막는다
  if (!timeUnknown && !str(form.get("birthHour")).trim()) return { error: "태어난 시각을 0~23시로 적거나 ‘몰라요’를 골라 주세요.", field: "time" };
  const req: ProfileRequest = {
    ...(name ? { name } : {}),
    gender: str(form.get("gender")),
    calendar: str(form.get("calendar")),
    isLeapMonth: form.get("isLeapMonth") === "on",
    birthYear: str(form.get("birthYear")),
    birthMonth: str(form.get("birthMonth")),
    birthDay: str(form.get("birthDay")),
    // 시각을 모르면 둘 다 비운다 (약속)
    birthHour: timeUnknown ? null : str(form.get("birthHour")),
    birthMinute: timeUnknown ? null : str(form.get("birthMinute")),
    city: str(form.get("city")),
  };
  try {
    await saveProfile(req);
  } catch (e) {
    return toFormState(e);
  }
  // 원래 액션과 같다: 처음이든 고치기든 내 카드 공개(/welcome)로. 온보딩 칸을 히스토리에 남기지 않는다
  navigate("/welcome", "replace");
  return { error: null };
}

/**
 * 설정의 NameForm: name. 이름만 받는 창구가 없어, 저장된 생년월일을 읽어 이름만 바꿔 PUT /profile로 다시 보낸다.
 * 검증 글귀는 원래 액션과 같다(validateName).
 */
export async function saveNameAction(_prev: FormState, form: FormData): Promise<FormState> {
  const checked = validateName(form.get("name"));
  if (!checked.ok) return { error: checked.error, field: "name" };
  try {
    const p = await getProfile();
    if (!p) return { error: "생년월일을 먼저 넣어 주세요." };
    await saveProfile({ ...p.birth, name: checked.value });
  } catch (e) {
    return toFormState(e);
  }
  refresh();
  return { error: null };
}

// ---------- 계정 ----------
/** 기록·생년월일·계정 모두 지우기 (설정 화면이 생기면 ClearAllButton이 부른다) */
export async function deleteAllAction(): Promise<void> {
  try {
    await deleteAccount();
  } catch (e) {
    console.error("기록 모두 지우기 실패", e);
    return;
  }
  await clearSession();
  window.location.reload();
}
