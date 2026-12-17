"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { saveEntryAction, type FormState } from "@/app/actions";
import { DeleteEntryButton } from "@/components/DeleteEntryButton";
import { MAX_DIARY, MAX_NOTE, MAX_TOMORROW_NOTE, MAX_WORD, MOODS, MOOD_PICK, STATE_AXES, canonicalMood, isPickMood, moodTone, stateCount, type Areas, type StateKey, type StateLevel, type States } from "@/lib/entry";
import { track } from "@/lib/analytics";
import { lengthBucket } from "@/lib/analytics/core";
import { dropSaveBurst, openSaveBurst } from "@/lib/burst";
import { DiarySheet } from "@/components/DiarySheet";

/** 명세 77: "일기 쓰기" 버튼 그림(에셋 키트 — 디자이너가 saju-assets로 만든다) */
export const DIARY_BUTTON_ART = "/ui/diary-button.webp";
/** 명세 77: 일기 창에 쓰던 글을 이 기기에 잠시 남겨 둔다(앱이 꺼져도 잃지 않게). 저장을 누르면 지운다. 서버 · 통계로는 가지 않는다 */
const draftKey = (date: string) => `saju-diary-draft:${date}`;
function readDraft(date: string): string {
  try {
    return window.localStorage.getItem(draftKey(date)) ?? "";
  } catch {
    return "";
  }
}
function writeDraft(date: string, text: string): void {
  try {
    if (text.trim()) window.localStorage.setItem(draftKey(date), text);
    else window.localStorage.removeItem(draftKey(date));
  } catch {
    /* 저장소가 없으면 남기지 않을 뿐 */
  }
}
/** 명세 77: 일기 길이 구간 — 한 줄(lengthBucket)보다 길게 나눈다 */
const diaryBucket = (n: number): "0" | "1-100" | "101-300" | "301-1000" | "1001+" =>
  n <= 0 ? "0" : n <= 100 ? "1-100" : n <= 300 ? "101-300" : n <= 1000 ? "301-1000" : "1001+";
const mdOf = (date: string): string => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;

/** 어느 날의 기록인지 — 이용 통계용 (날짜 자체는 보내지 않는다) */
export type WriteWhen = "today" | "last_night" | "past";

interface Props {
  date: string;
  when?: WriteWhen;
  /** "오늘의 한마디" 안내 문구(명세 77). 과거 날짜면 "그날을…" (B7). 없으면 오늘 문구 */
  notePlaceholder?: string;
  initial: { happiness: number; areas: Areas | null; states?: States | null; moods: string[]; note: string; tomorrowNote: string; /** 명세 77 */ diary?: string } | null;
  /**
   * 미리 받아 둘 그림(팡 조각·카드·틀). 쓰기 화면이 열릴 때 preload하면 기록을 안 쓰고 나가는 사람도 전부 받았다(전체검토 C-P1).
   * 명세 68: 팡이 저장을 누르는 순간 뜨므로, 행복도를 처음 고르는 순간 받기 시작한다(저장하려는 사람만)
   */
  warmAssets?: readonly string[];
  /**
   * 명세 68 (2026-12-16): 저장을 누르는 순간 띄울 팡의 재료 — 그날 일진 카드 · 그날을 부르는 말.
   * 있으면 저장 왕복을 기다리지 않고 바로 팡(lib/burst.ts openSaveBurst)을 띄우고, 저장이 실패하면 거둔다
   */
  burst?: { ganjiKo: string; ganjiHanja: string; cardSrc: string; when: string };
  /** 명세 75 → 77: 오늘의 질문 — 오늘 쓸 때만. 일기 창 쓰기 칸 위 안내 한 줄(답은 안 써도 된다) */
  question?: { tag: string; text: string } | null;
  /** 명세 76: 내일 카드 — 오늘 쓸 때만. "내일의 나에게" 쪽지에 내일 일진 카드 얼굴과 이름 */
  tomorrow?: { ganjiKo: string; cardSrc: string } | null;
}

/** 지난 기록의 기분을 지금 고르기의 이름으로 (행복함 → 기쁨). 묶이지 않는 이름(바쁨·생각 많음·아픔)은 그대로 두고 hidden으로 지킨다 */
const toPick = (ms: readonly string[]): string[] => [...new Set(ms.map(canonicalMood))];

const HAPPINESS_HINT: Record<number, string> = {
  1: "많이 힘들었어요",
  3: "힘든 편이었어요",
  5: "그럭저럭",
  7: "괜찮았어요",
  9: "아주 좋았어요",
  10: "최고였어요",
};

function hint(n: number): string {
  for (let k = n; k >= 1; k--) if (HAPPINESS_HINT[k]) return HAPPINESS_HINT[k];
  return "";
}

/**
 * 쓰기 폼 — 일기장 페이지 한 장 (톤 v3, 2026-10-31 개편).
 * - 행복도: 1~10 도장 하나(필수). 2026-11-01 사용자 결정 — 영역 평균 × 2로 정하던 것을 되돌렸다(6줄이 다 채워야 하는 것처럼 보였고, 평균이 내 느낌과 어긋났다).
 * - 오늘 있었던 일 (2026-11-14): 하루의 속도 + 십신 다섯 갈래(사람·말·돈·책임·생각)를 세 단계로, 선택. 갈래마다 "더 적기"를 펼치면 세부 낱말.
 *   영역 점수는 평가라 별일 없는 날엔 안 매기게 됐다 — 상태는 묘사라 매일 고를 수 있다. "평범한 하루"는 안 고른 줄을 전부 가운데로 채운다.
 *   같은 단계를 다시 누르면 비운다.
 * - 영역: 여섯 영역 5단계 도장, 선택. 2026-11-14부터 접어 둔다(지난 기록과 영역 통계는 그대로). 같은 도장을 다시 누르면 비운다.
 * - 그래서 마음은: 기분 네 갈래(들뜸·편안·날카로움·가라앉음) 21개, 개수 제한 없음. 저장 이름은 예전 기분 이름 그대로.
 * - 한 줄 메모, 그리고 "내일의 나에게" 쪽지(100자, 다음 날 오늘 화면 위에 펼쳐진다) — "오늘의 포인트" 자리를 대신한다.
 * 폼 필드: happiness=1~10, state_<key>=1~3, state_tags(여러 개), moods, note, tomorrow_note.
 */
export function EntryForm({ date, when = "today", notePlaceholder, initial, warmAssets = [], burst, question = null, tomorrow = null }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveEntryAction, { error: null });
  const [happiness, setHappiness] = useState<number | null>(initial?.happiness ?? null);
  const [states, setStates] = useState<States>(initial?.states ?? {});
  const [moods, setMoods] = useState<string[]>(toPick(initial?.moods ?? []));
  const [note, setNote] = useState(initial?.note ?? "");
  const [tomorrowNote, setTomorrowNote] = useState(initial?.tomorrowNote ?? "");
  // 명세 77: 일기 창의 일기와 창 열림
  const [diary, setDiary] = useState(initial?.diary ?? "");
  const [diaryOpen, setDiaryOpen] = useState(false);
  // 지난 기록의 한 줄이 길거나 여러 줄이면 짧은 칸에 넣지 않고 예전 칸(여러 줄)으로 그대로 보여 준다 — 잘리지 않게
  const longNote = useRef(((initial?.note ?? "").length > MAX_WORD || (initial?.note ?? "").includes("\n"))).current;
  // 행복도 없이 저장을 누르면 그 자리로 데려가 이유를 보여 준다 (버튼을 막아 두면 눌러도 반응이 없어 저장된 줄 안다)
  const [missingHappiness, setMissingHappiness] = useState(false);
  // 2026-12-02 버그: "자세히"의 open을 고른 낱말 수에 묶어 두면 마지막 낱말을 풀 때 고르던 칸이 접혔다.
  // 처음 그릴 때 이미 고른 낱말이 있는 축만 열어 두고, 그 뒤 여닫이는 브라우저(details)에 맡긴다.
  const openAtStart = useRef<string[]>(initial?.states?.tags ?? []);
  const happinessRef = useRef<HTMLFieldSetElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // 이용 통계 (측정.md): 열림 한 번, 저장 시도·막힘·오류. 본문·날짜는 보내지 않는다
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track("diary_write_open", { when, edit: Boolean(initial) });
  }, [when, initial]);
  // 명세 68: 저장을 누르는 순간 띄운 팡의 번호 (실패하면 거둔다)
  const burstId = useRef<number | null>(null);
  useEffect(() => {
    if (state.error) track("diary_save_error", { when });
    // 명세 68: 저장을 누르는 순간 띄운 팡을 거둔다 — 아래 오류 글이 보이게
    if (state.error && burstId.current !== null) {
      dropSaveBurst(burstId.current);
      burstId.current = null;
    }
  }, [state, when]);

  // 명세 68: 팡 그림은 행복도를 처음 고르는 순간 받기 시작한다 — 팡이 저장을 누르는 즉시 뜨므로 그때는 늦다
  const warmed = useRef(false);
  useEffect(() => {
    if (happiness === null || warmed.current) return;
    warmed.current = true;
    for (const src of warmAssets) {
      const img = new Image();
      img.decoding = "async";
      img.src = src;
    }
  }, [happiness, warmAssets]);

  // 하이드레이션 전에 누른 값을 잃지 않는다 (2026-10-08 진단: 폰에서 JS가 붙기 전 첫 탭은 native 입력만 바뀌고
  // React 상태는 비어 "첫 클릭이 안 먹은" 것처럼 보였다). 그림은 CSS `input:checked +`가 바로 그리고, 여기서 DOM 값을 상태로 끌어온다.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    const h = Number(fd.get("happiness"));
    if (h >= 1 && h <= 10) setHappiness((cur) => cur ?? h);
    const st: States = {};
    for (const a of STATE_AXES) {
      const v = Number(fd.get(`state_${a.key}`));
      if (v >= 1 && v <= 3) st[a.key] = v as StateLevel;
    }
    const tags = fd.getAll("state_tags").filter((t): t is string => typeof t === "string");
    if (tags.length) st.tags = tags;
    if (stateCount(st) || tags.length) setStates((cur) => (stateCount(cur) || cur.tags?.length ? cur : st));
    const ms = fd.getAll("moods").filter((m): m is string => typeof m === "string");
    if (ms.length) setMoods((cur) => (cur.length ? cur : ms));
    const n = fd.get("note");
    if (typeof n === "string" && n) setNote((cur) => cur || n);
    const t = fd.get("tomorrow_note");
    if (typeof t === "string" && t) setTomorrowNote((cur) => cur || t);
  }, []);

  // 명세 77: 이 기기에 남은 일기 초안 — 저장한 일기가 없거나, 초안이 저장한 일기에 이어 쓴 것이면 되살린다
  useEffect(() => {
    const draft = readDraft(date);
    if (!draft) return;
    const saved = initial?.diary ?? "";
    if (draft !== saved && (!saved || draft.startsWith(saved))) setDiary(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);
  // 쓰는 동안 0.4초마다 초안을 남긴다(저장 전 앱이 꺼져도 남게)
  useEffect(() => {
    if (diary === (initial?.diary ?? "")) return;
    const id = window.setTimeout(() => writeDraft(date, diary), 400);
    return () => window.clearTimeout(id);
  }, [diary, date, initial]);
  // 저장이 실패하면 초안을 다시 남긴다(저장을 누를 때 지웠다)
  useEffect(() => {
    if (state.error && diary.trim()) writeDraft(date, diary);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function openDiary() {
    track("diary_sheet_open", { when, filled: diary.trim().length > 0 });
    setDiaryOpen(true);
  }

  function pickHappiness(n: number) {
    setMissingHappiness(false);
    setHappiness(n);
  }

  function pickState(key: StateKey, level: StateLevel) {
    // 같은 단계를 다시 누르면 비운다
    setStates((cur) => {
      const next = { ...cur };
      if (next[key] === level) delete next[key];
      else next[key] = level;
      return next;
    });
  }

  function toggleStateTag(tag: string) {
    setStates((cur) => {
      const tags = cur.tags ?? [];
      const nextTags = tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
      const next = { ...cur };
      if (nextTags.length) next.tags = nextTags;
      else delete next.tags;
      return next;
    });
  }

  /** 평범한 하루: 아직 안 고른 줄을 전부 가운데(보통)로 */
  function fillPlain() {
    setStates((cur) => {
      const next = { ...cur };
      for (const a of STATE_AXES) if (typeof next[a.key] !== "number") next[a.key] = 2;
      return next;
    });
  }

  function toggleMood(m: string) {
    setMoods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  }

  // form action 대신 onSubmit으로 보낸다. React 19는 action 폼을 제출 뒤 비우는데,
  // 서버에서 오류가 났을 때 적은 내용이 사라지면 안 된다.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (happiness === null) {
      track("diary_save_blocked", { reason: "happiness", when });
      setMissingHappiness(true);
      happinessRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      happinessRef.current?.querySelector("input")?.focus({ preventScroll: true });
      return;
    }
    const data = new FormData(e.currentTarget);
    track("diary_save", {
      when,
      edit: Boolean(initial),
      happiness,
      states_count: stateCount(states),
      state_tags_count: states.tags?.length ?? 0,
      mood: moods[0] ?? null,
      moods_count: moods.length,
      length_bucket: lengthBucket(note.trim().length),
      tomorrow_note: tomorrowNote.trim().length > 0,
      // 명세 77: 일기 창 — 길이 구간만(글은 보내지 않는다)
      diary_bucket: diaryBucket([...diary.trim()].length),
      // 명세 75: 오늘의 질문이 보인 저장인지 — 한 줄 칸을 채운 비율을 질문 전 · 후로 나눠 본다
      day_question: Boolean(question),
    });
    // 명세 68: 저장 왕복을 기다리지 않고 팡을 바로 — 그날 운세 · 남은 날 · 지난 도장은 나 화면이 서버 답으로 채운다(BurstLanding)
    if (burst) burstId.current = openSaveBurst({ date, happiness, ...burst });
    // 명세 77: 초안은 저장을 누를 때 지운다 — 실패하면 위 effect가 다시 남긴다
    writeDraft(date, "");
    startTransition(() => action(data));
  }

  const stCount = stateCount(states);
  const stateTags = states.tags ?? [];

  return (
    <>
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="entryDate" value={date} />

      {/* 카드 종이 한 장 */}
      <div className="card-frame card-paper flex flex-col gap-7 p-5">
        <fieldset ref={happinessRef} className="entry-happy">
          <legend className="text-[17px] font-bold">행복도</legend>
          <p className={`entry-areas__total mt-1 text-sm ${missingHappiness && happiness === null ? "font-bold text-danger" : "text-muted"}`} aria-live="polite">
            {happiness !== null
              ? (
                // 도장을 누를 때마다 숫자가 "팡" — key가 바뀌면 .entry-areas__score[data-pop] 애니메이션이 한 번 돈다 (명세 31 6절)
                <span className="entry-areas__sum">
                  <span key={happiness} className="entry-areas__score" data-pop="">
                    {happiness}
                  </span>
                  <span className="entry-areas__hint">점, {hint(happiness)}</span>
                </span>
              )
              : missingHappiness
                ? "행복도를 먼저 골라 주세요"
                : "1부터 10까지, 도장 하나"}
          </p>
          {/* 2026-10-31 사용자 Q3: 행복도를 분홍 막대로 — 10점 기준으로 차오른다(--h 0~1). 모양은 디자이너(.happy-bar) */}
          {happiness !== null && (
            <span className="happy-bar mt-2" role="meter" aria-label="행복도" aria-valuemin={0} aria-valuemax={10} aria-valuenow={happiness} style={{ "--h": happiness / 10 } as React.CSSProperties}>
              <span className="happy-bar__fill" />
            </span>
          )}
          {/* 도장 열 10개 — 375px에서 5 × 2줄(카드 안쪽 267px → 도장 약 47px, 손가락 자리 40px 이상). 10개 한 줄이면 23px이라 두 줄 (명세 34) */}
          <div className="entry-happy__stamps mt-3 grid grid-cols-5 gap-2">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
              const on = happiness === n;
              return (
                <label key={n} className="relative">
                  <input type="radio" name="happiness" value={n} checked={on} onChange={() => pickHappiness(n)} aria-label={`${n}점`} className="peer sr-only" />
                  {/* 찍힘은 CSS `input:checked +`가 바로 그린다 (하이드레이션 전 첫 탭). 단계 면은 data-level(1~3 남색 · 4~5 종이 · 6~7 금빛 · 8~10 moss — 달력 v3.22 네 단계와 같은 기준) */}
                  <span
                    data-level={n}
                    className={`stamp entry-happy__stamp flex aspect-square cursor-pointer items-center justify-center font-serif peer-focus-visible:outline-2 peer-focus-visible:outline-ink ${on ? "stamp--on" : ""}`}
                  >
                    {n}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* 오늘 있었던 일 (2026-11-14, 명세 37 → 명세 54 · 톤 v3.58): 하루의 속도 + 십신 다섯 갈래. 줄마다 세 단계 라디오(state_<key>), 갈래 줄은 "자세히"를 펼치면 세부 낱말(state_tags).
            명세 54(앱 주인 "선택하는 것들이 조금 더 깔끔하고 가시성 있게"): 안 고른 칸은 종이(가는 선과 먹 글자), 고른 칸만 남색 면 — 찢긴 띠지 재료는 이 화면에서 쓰지 않는다.
            한 줄 = 이름 열 + 이어 붙은 세 칸 자(.axis-seg). 같은 날 후속(앱 주인 "토글을 펼쳤을 때 더 깔끔하게 … 정렬도 깔끔하게"): "자세히"는 축 이름 아래로, 펼친 낱말은 자와 같은 세로선의 세 칸 격자. 폼 필드의 name · value · 동작은 그대로. 모양은 globals.css v3.58 블록 */}
        <fieldset className="entry-states">
          <legend className="entry-states__legend">
            <span className="entry-states__title">
              오늘 있었던 일{stCount > 0 && <span className="entry-count">{stCount}</span>}
            </span>
            <span className="entry-states__note">별일 없으면 안 골라도 돼요</span>
          </legend>
          <button type="button" className="entry-states__plain pick-plain" onClick={fillPlain} disabled={stCount === STATE_AXES.length}>
            평범한 하루
          </button>
          <div className="axis-rows">
            {STATE_AXES.map((a) => {
              const picked = a.tags.filter((t) => stateTags.includes(t.key)).length;
              return (
                <div key={a.key} className="axis" data-axis={a.key} data-group={a.group ?? undefined} data-more={a.tags.length > 0 ? "" : undefined}>
                  <div className="axis__main" role="radiogroup" aria-label={a.label}>
                    <span className="axis__name">{a.label}</span>
                    <div className="axis-seg">
                      {a.levels.map((word, i) => {
                        const level = (i + 1) as StateLevel;
                        const on = states[a.key] === level;
                        return (
                          <label key={level} className="axis-seg__slot">
                            <input
                              type="radio"
                              name={`state_${a.key}`}
                              value={level}
                              checked={on}
                              onChange={() => pickState(a.key, level)}
                              onClick={() => {
                                // 이미 고른 단계를 누르면 change가 안 난다 — 여기서 비운다
                                if (on) pickState(a.key, level);
                              }}
                              className="peer sr-only"
                            />
                            {/* 찍힘은 CSS `input:checked +`가 바로 그린다 (하이드레이션 전 첫 탭) */}
                            <span data-level={level} className="axis-seg__cell">
                              {word}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  {a.tags.length > 0 && (
                    <details className="axis__more" open={a.tags.some((t) => openAtStart.current.includes(t.key)) || undefined}>
                      <summary className="axis__more-head">
                        {/* 축 이름 아래(왼쪽 열)의 작은 글자 버튼: 닫힘 "자세히" / 열림 "접기" — 어느 쪽을 보일지는 CSS(details[open]) */}
                        <span className="axis__more-word" data-when="closed">
                          자세히
                        </span>
                        <span className="axis__more-word" data-when="open">
                          접기
                        </span>
                        {picked > 0 && <span className="entry-count">{picked}</span>}
                      </summary>
                      <div className="axis__tags">
                        {a.tags.map((t) => {
                          const on = stateTags.includes(t.key);
                          return (
                            <label key={t.key} className="pick-slot">
                              <input type="checkbox" name="state_tags" value={t.key} checked={on} onChange={() => toggleStateTag(t.key)} className="peer sr-only" />
                              <span className="pick pick--sub">{t.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>

        {/* 그래서 마음은 (2026-11-14, 명세 37 → 명세 54): 기분 네 갈래 21개. value는 예전 기분 이름 그대로(name), 화면 말은 label.
            무리 이름은 칸들 위 작은 머리말, 칸은 폭이 같은 세 칸 격자. 안 고른 칸은 결과 상관없이 같은 종이 칸, 고른 칸만 그 기분의 결(moodTone)대로 금빛 면 또는 남색 면 */}
        <fieldset className="entry-moods">
          <legend className="entry-moods__legend">
            <span className="entry-moods__title">
              그래서 마음은{moods.length > 0 && <span className="entry-count">{moods.length}</span>}
            </span>
            <span className="entry-moods__note">몇 개든, 안 골라도 돼요</span>
          </legend>
          <div className="mood-groups">
            {MOOD_PICK.map((sec) => (
              <div key={sec.key} className="mood-group" data-group={sec.key} role="group" aria-label={sec.label}>
                <p className="mood-group__head">{sec.label}</p>
                <div className="mood-grid">
                  {sec.moods.map((m) => {
                    const on = moods.includes(m.name);
                    // 긴 이름(따뜻함·사랑받음 …)은 가운뎃점 자리에서 두 줄로 나눠 한 칸에 넣는다 — 줄이 들쭉날쭉 꺾이지 않는다
                    const parts = m.label.length >= 7 ? m.label.split("·") : [m.label];
                    return (
                      <label key={m.name} className="pick-slot">
                        <input type="checkbox" name="moods" value={m.name} checked={on} onChange={() => toggleMood(m.name)} className="peer sr-only" />
                        <span data-tone={moodTone(m.name)} className="pick pick--mood" aria-label={m.label}>
                          {parts.map((part) => (
                            <span key={part}>{part}</span>
                          ))}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          {/* 지난 기록의 기분 가운데 지금 고르기에 없는 것(바쁨·생각 많음·아픔, 목록 밖)은 잃지 않게 그대로 보낸다 */}
          {moods
            // 2026-12-02: 서버(validateEntry)가 받는 이름만 — 목록(MOODS)에도 없는 옛 이름을 보내면 "목록에 없는 기분"으로 저장이 막혔다
            .filter((m) => !isPickMood(m) && (MOODS as readonly string[]).includes(m))
            .map((m) => (
              <input key={m} type="hidden" name="moods" value={m} />
            ))}
        </fieldset>

        {/* 명세 51(2026-11-20 앱 주인 "입력도 빼기"): 영역 점수 접힘 칸은 없다 — 통계에서 영역을 뺐으니 받기만 하고 쓰이지 않는 입력이 된다.
            있었던 일과 마음이 그 자리를 맡는다. 이미 저장된 영역 값은 지우지 않는다(서버는 영역 입력이 없으면 지난 값을 건드리지 않는다) */}

        {/* 명세 77 (2026-12-17 주인 "오늘의 한마디 or 한 단어 이런식으로 짧게"): 예전 "한 줄" 칸이 "오늘의 한마디"가 됐다(필드 이름 note는 그대로).
            지난 기록의 한 줄이 길면 잘리지 않게 예전처럼 여러 줄 칸으로. 그날의 질문(명세 75)은 일기 창으로 옮겼다 */}
        <div className="entry-note entry-word">
          <label htmlFor="note" className="text-[17px] font-bold">
            오늘의 한마디
          </label>
          {longNote ? (
            <textarea
              id="note"
              name="note"
              rows={3}
              maxLength={MAX_NOTE}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={notePlaceholder ?? "한 단어도 좋아요"}
              className="ruled mt-2 w-full resize-none bg-transparent px-1 font-hand text-[17px] break-keep text-ink placeholder:font-sans placeholder:text-[16px] placeholder:text-faint focus:outline-none focus-visible:outline-2 focus-visible:outline-ink"
            />
          ) : (
            <input
              id="note"
              name="note"
              type="text"
              enterKeyHint="done"
              maxLength={MAX_WORD}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={notePlaceholder ?? "한 단어도 좋아요"}
              className="entry-word__input ruled mt-2 w-full bg-transparent px-1 font-hand text-[19px] text-ink placeholder:font-sans placeholder:text-[16px] placeholder:text-faint focus:outline-none focus-visible:outline-2 focus-visible:outline-ink"
            />
          )}
        </div>

        {/* 명세 77: "일기 쓰기" 그림 버튼 → 큰 일기 창. 쓴 글이 있으면 "이어 쓰기" + 글자 수 + 첫 줄. 모양은 디자이너(.diary-open*) */}
        <button type="button" className="diary-open" data-filled={diary.trim() ? "" : undefined} onClick={openDiary} aria-haspopup="dialog">
          <img className="diary-open__art" src={DIARY_BUTTON_ART} alt="" aria-hidden width={96} height={96} decoding="async" />
          <span className="diary-open__words">
            <span className="diary-open__label">{diary.trim() ? "일기 이어 쓰기" : "일기 쓰기"}</span>
            <span className="diary-open__sub">
              {diary.trim() ? `${[...diary.trim()].length.toLocaleString("ko-KR")}자 · ${diary.trim().split("\n")[0]}` : "길게 써도, 이모티콘도 좋아요"}
            </span>
          </span>
        </button>
        {/* 일기 글은 이 hidden으로 저장된다(창 안 쓰기 칸에는 name이 없다) */}
        <input type="hidden" name="diary" value={diary} />
        <DiarySheet
          open={diaryOpen}
          onClose={() => setDiaryOpen(false)}
          value={diary}
          onChange={setDiary}
          maxLength={MAX_DIARY}
          title={`${mdOf(date)}${burst ? ` ${burst.ganjiKo}일` : ""}의 일기`}
          question={question}
          moods={moods}
        />

        {/* 내일의 나에게 (2026-10-31, "오늘의 포인트" 자리): 쪽지(키트 note-slip) 한 장. 다음 날 오늘 화면 위에 펼쳐진다 */}
        <div className="note-slip entry-tomorrow">
          <label htmlFor="tomorrow_note" className="note-slip__label">
            내일의 나에게{" "}
            {/* 명세 76: 오늘 쓸 때는 내일 카드 — 이름과 얼굴만(내일 운세는 보이지 않는다). 모양은 디자이너(.note-slip__card) */}
            <span className="note-slip__sub">{tomorrow ? `내일은 ${tomorrow.ganjiKo}일 · 쪽지는 ${tomorrow.ganjiKo}일 아침에 펼쳐져요` : "내일 아침 오늘 화면에 펼쳐져요"}</span>
            {tomorrow && <img className="note-slip__card" src={tomorrow.cardSrc} alt="" aria-hidden width={44} height={44} loading="lazy" decoding="async" />}
          </label>
          <textarea
            id="tomorrow_note"
            name="tomorrow_note"
            rows={2}
            maxLength={MAX_TOMORROW_NOTE}
            value={tomorrowNote}
            onChange={(e) => setTomorrowNote(e.target.value)}
            placeholder="내일의 나에게 한마디"
            className="note-slip__text mt-1 w-full resize-none bg-transparent font-hand text-[17px] break-keep text-ink placeholder:font-sans placeholder:text-[15px] placeholder:text-faint focus:outline-none focus-visible:outline-2 focus-visible:outline-ink"
          />
        </div>

        {/* 2026-12-02 앱 주인: "일기의 내용은 절대 노출이 안 된다는 말들도 앱에서 보여 줘야 해."
            코드가 실제로 하는 대로만 적는다 — 한 줄과 쪽지의 글은 운세 모델(lib/fortune)에도 통계(위 track: 길이 구간 · 있음/없음만)에도 가지 않는다 */}
        <p className="mt-4 text-[13px] leading-[1.6] text-muted">
          여기 적은 글은 다른 사람에게 보이지 않아요. 운세를 쓰는 AI에게도, 통계 도구에도 보내지 않아요.{" "}
          <a href="/privacy" className="tap underline underline-offset-4">
            자세히
          </a>
        </p>
      </div>

      {state.error && (
        <p role="alert" className="text-[15px] text-danger">
          {state.error}
        </p>
      )}

      {/* 화면에 금색 면은 이것 하나 */}
      <button
        type="submit"
        disabled={pending}
        className="gold-plate h-14 rounded-xl text-[17px] font-bold text-gold-ink disabled:opacity-40"
      >
        {pending ? "저장하는 중…" : "저장하기"}
      </button>
    </form>
    {/* 고치기 모드에서만: 두 번 눌러 지우기 (actions.ts deleteEntryAction) */}
    {initial && <DeleteEntryButton date={date} />}
    </>
  );
}
