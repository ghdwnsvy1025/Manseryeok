// 앱인토스판(apps/toss)과 서버(apps/diary의 /api/toss/*) 사이의 약속 (2026-12-02).
// 앱인토스 미니앱은 정적 파일 묶음이라 서버 컴포넌트·서버 액션을 못 쓴다 — 화면이 필요한 자료를 이 창구들에 JSON으로 묻는다.
// 서버와 클라이언트가 이 파일의 타입을 같이 쓴다(클라이언트는 타입만 가져간다 — 값·서버 전용 모듈을 끌어오지 않는다).
//
// 공통 규칙
// - 주소: `${API_BASE}/api/toss/...`. 요청·응답 모두 JSON(UTF-8).
// - 인증: `POST /api/toss/session`만 빼고 전부 `Authorization: Bearer <token>`. 쿠키를 쓰지 않는다(iOS 서드파티 쿠키 차단).
// - 실패: HTTP 상태 + `TossError`. 401 = 토큰 없음·만료(클라이언트가 세션을 다시 연다), 400 = 입력 오류(`field`가 있으면 그 칸), 404, 409, 429, 500.
// - CORS: 미니앱 Origin(`https://<appName>.apps.tossmini.com`, `https://<appName>.private-apps.tossmini.com`)과 개발용 localhost만 허용. OPTIONS 사전 요청에 답한다.
// - 날짜는 전부 KST 기준 "YYYY-MM-DD". 서버가 "오늘"을 정한다(클라이언트 시계를 믿지 않는다).
import type { GapNotice } from "@/lib/gap";
import type { States } from "@/lib/entry";
import type { FortuneContent } from "@/lib/fortune/types";
import type { FortuneRecall } from "@/lib/fortune/recall";
import type { ProfileField } from "@/lib/profile";
// 아래는 "나" 창구(MeResponse)가 쓰는 타입 (2026-12-02 더함)
import type { Areas } from "@/lib/entry";
import type { CalendarMonth } from "@/lib/calendar";
import type { SajuChart } from "@/lib/saju/chart";
import type { YearFlow } from "@/lib/saju/yearFlow";
import type { AlbumRound, RowProgress } from "@/lib/stats/ganji";
import type { DayEvent } from "@/lib/stats/events";
import type { TodayCue } from "@/lib/stats/cue";
import type { DayQuestion, LookBack } from "@/lib/stats/question";
import type { TermBoard, TermProgress } from "@/lib/stats/jeolgi";
import type { FortuneAccuracy, MoodCount, SeriesPoint, Streak, Unlock } from "@/lib/stats/extra";
import type { Bucket, GanjiCell, Highlights } from "@/lib/stats/ganji";
import type { ForecastVersus, HappyWhen } from "@/lib/stats/insight";
import type { GlyphState } from "@/lib/stats/states";

export interface TossError {
  error: string;
  /** 입력 오류일 때 어느 칸인지 */
  field?: string;
}

// ---------- 세션 ----------
/** POST /api/toss/session — 토스 사용자 식별키로 우리 세션을 연다 */
export interface SessionRequest {
  /** `User.createAnonymousKeyAuthCode()`가 준 1회용 코드(300초). 서버가 토스 서버와 mTLS로 바꿔 식별키를 받는다 */
  authCode?: string;
  /** 개발용(운영에서는 거절): 토스 앱 밖에서 시험할 때 쓰는 가짜 식별키. 서버 환경변수 TOSS_DEV_AUTH=1일 때만 */
  devKey?: string;
}
export interface SessionResponse {
  /** 우리 서버가 서명한 토큰. 클라이언트가 보관했다가 Authorization 헤더에 싣는다 */
  token: string;
  /** 만료 시각(ISO). 지나면 세션을 다시 연다 */
  expiresAt: string;
  /** 생년월일을 이미 넣었는가 — 아니면 온보딩부터 */
  hasProfile: boolean;
  /** 이번에 새로 만들어진 사용자인가(처음 온 사람 — AI 고지를 띄울 때 쓴다) */
  isNew: boolean;
}

// ---------- 프로필 ----------
/** 화면이 쓰는 내 사주 요약 */
export interface ProfileView {
  name: string;
  /** 내 일주 한글("기축")과 한자("己丑") */
  dayGanjiKo: string;
  dayGanjiHanja: string;
  /** 60갑자 세트의 그림 주소(정적 파일 — 미니앱 묶음 안의 같은 경로) */
  cardSrc: string;
  faceSrc: string;
  characterSrc: string;
  /** 고치기 화면에 다시 채울 입력값 */
  birth: {
    gender: "male" | "female";
    calendar: "solar" | "lunar";
    isLeapMonth: boolean;
    birthYear: number;
    birthMonth: number;
    birthDay: number;
    birthHour: number | null;
    birthMinute: number | null;
    city: string;
  };
}
/** GET /api/toss/profile → ProfileView | 404 */
/** PUT /api/toss/profile — 생년월일 저장(처음·고치기). 본문은 온보딩 폼과 같은 칸 */
export interface ProfileRequest {
  name?: string;
  gender: string;
  calendar: string;
  isLeapMonth?: boolean | string;
  birthYear: number | string;
  birthMonth: number | string;
  birthDay: number | string;
  /** 시각을 모르면 둘 다 비운다 */
  birthHour?: number | string | null;
  birthMinute?: number | string | null;
  city?: string;
}
export type ProfileResponse = ProfileView;
export interface ProfileErrorBody extends TossError {
  field?: ProfileField;
}

// ---------- 오늘 ----------
export interface EntryView {
  date: string;
  happiness: number;
  moods: string[];
  /** 명세 77: "오늘의 한마디" */
  note: string | null;
  states: States | null;
  tomorrowNote: string | null;
  /** 명세 77: 일기 창의 일기. 옛 서버면 없음 */
  diary?: string | null;
}
export type FortuneState =
  /** 바로 그릴 수 있다 */
  | { status: "ready"; content: FortuneContent; vote: 1 | -1 | null }
  /** 만드는 중 — `GET /api/toss/fortune-status`를 3초마다 묻는다 */
  | { status: "pending"; fingerprint: string };
/** GET /api/toss/today */
export interface TodayResponse {
  today: string;
  /** "12월 2일 수요일" */
  dateLabel: string;
  /** 오늘 일진: 한글·한자·그림 */
  ganji: { ko: string; hanja: string; faceSrc: string };
  /** 생년월일이 없으면 null — 온보딩으로 */
  profile: ProfileView | null;
  /** 운세 계산 판본("v5.0") */
  fortuneVersion: string;
  fortune: FortuneState | null;
  /** 밤(18시~05시)이고 기록이 하나라도 있으면 운세를 접어 둔다 */
  fortuneDefaultOpen: boolean;
  /** "내 기록으로 본 오늘"에 쓰는 지난 사실. 없으면 null */
  recall: FortuneRecall | null;
  /** 오늘 기록. 아직 안 썼으면 null */
  entry: EntryView | null;
  /** 새벽 4시 전이고 어제 기록이 없으면 어제 날짜 — 쓰기가 어제로 열린다. 아니면 null */
  carryDate: string | null;
  /** 어젯밤의 내가 남긴 말 */
  yesterdayNote: string | null;
  /** 어제가 비었거나 오래 비웠을 때의 한 줄 */
  gap: GapNotice;
  /** 오늘 기록 카드 아래 소식: 오늘 일진 카드를 몇 번째 만났는지, 모은 카드 수, 연속 기록 */
  news: {
    sameGanjiTimes: number;
    metCards: number;
    streak: number;
    /** 명세 74: 지금 연속 안에서 쉰 날 수. 없으면(옛 서버) 0 */
    rests?: number;
    /** 명세 70(뺌): 서버는 더 보내지 않는다 — 2026-12-17 주인 "절기가 칸을 좀 많이 차지하는 느낌이야. 절기를 없애줘". 없으면 칩은 연속 기록 */
    term?: TermProgress;
    /** 명세 72: 모은 카드 판의 지금 바퀴(1 = 첫 판). 2 이상이면 "모은 카드 N / 60장" 대신 "두 바퀴째 N / 60칸". 없으면(옛 서버) 첫 판 */
    round?: AlbumRound;
  };
  /** 명세 73: 오늘 아직 안 썼으면, 오늘 쓰면 무엇이 되는지(오늘 머리 띠지 하나). 썼거나 새벽(어제를 쓰는 때)이면 null. 없으면(옛 서버) 띠지 없음 */
  cue?: TodayCue | null;
  /** 명세 75: 오늘의 질문(생년월일 전 · 새벽에 어제를 쓰는 때는 null). 없으면(옛 서버) 안 그린다 */
  question?: DayQuestion | null;
  /** 명세 75: 60일 전 같은 일진 날 내가 쓴 한 줄(오늘 아직 안 쓴 날만). 화면에만 — 운세 글감에는 안 간다 */
  lookBack?: LookBack | null;
  /** 명세 67 2판 → 68: "올해 흐름"(12월은 다음 해). 이름 + 좋은 것/조심할 것 영역 + 절기 달 12개(좋음 · 보통 · 조심) — 점수 숫자 없음.
   *  2026-12-16 나 탭에서 오늘로 옮겼다. 생년월일이 없거나 원국 계산이 실패하면 null */
  yearFlow: YearFlow | null;
}
/** GET /api/toss/fortune-status?date=YYYY-MM-DD&fingerprint=… → { status: "ready" | "pending" } */
export interface FortuneStatusResponse {
  status: "ready" | "pending";
}
/** POST /api/toss/vote — 운세 "맞아요/아니에요" */
export interface VoteRequest {
  date: string;
  vote: 1 | -1 | 0;
  /** "아니에요"의 이유(선택) */
  reason?: string | null;
}

// ---------- 쓰기 ----------
/** GET /api/toss/entry?date=YYYY-MM-DD — 쓰기 화면을 열 때. 날짜를 빼면 서버가 정한다(오늘, 새벽이면 어제) */
export interface EntryGetResponse {
  date: string;
  /** "12월 2일" */
  dateLabel: string;
  ganjiKo: string;
  /** today = 오늘, last_night = 새벽에 여는 어제, past = 지난 날 */
  when: "today" | "last_night" | "past";
  entry: EntryView | null;
  /** 날짜 이동: 전날, 다음 날(오늘보다 뒤면 null) */
  prevDate: string;
  nextDate: string | null;
}
/** PUT /api/toss/entry — 저장(같은 날이면 고친다) */
export interface EntrySaveRequest {
  entryDate: string;
  happiness: number;
  moods: string[];
  /** { pace: 3, money: 1, …, tags: ["treat"] } */
  states: States | null;
  /** 명세 77: "오늘의 한마디"(짧게) — 필드 이름은 그대로 note */
  note: string;
  tomorrowNote: string;
  /** 명세 77: 일기 창의 일기. 안 보내면(옛 묶음) 지난 값을 그대로 둔다 */
  diary?: string;
}
export interface EntrySaveResponse {
  entry: EntryView;
  ganjiKo: string;
  /** 저장 축하에 쓰는 값: 이 일진 카드를 몇 번째 만났는지, 처음 모은 카드인지 */
  sameGanjiTimes: number;
  firstMeet: boolean;
  /** 저장 뒤의 전체 기록 수(물음 인장이 열리는지 등) */
  total: number;
}
/** DELETE /api/toss/entry?date=YYYY-MM-DD → 204 */

// ---------- 계정 ----------
/** DELETE /api/toss/account — 기록·생년월일·계정을 모두 지운다(되돌릴 수 없다). → 204. 토스 "연결 끊기" 때도 같은 일을 한다 */

// ---------- 나 (2026-12-02 더함) ----------
// 나 탭(src/app/me/page.tsx)이 서버에서 계산해 조각에 넘기던 값을 그대로 JSON으로. 계산은 서버가 한다(src/lib/toss/me-view.ts) — 화면은 받은 값을 조각에 넘기기만 한다.
// 낱장(만세력 · 날짜 · 60갑자 · 글자 · 물음 둘)은 열릴 때 서버에 더 묻지 않는다 — 전부 이 응답 안의 값으로 그린다. 그래서 창구는 이것 하나다.

/** 날짜 낱장 · 달력 칸이 그리는 그날 기록 (components/MonthCalendar.tsx DayInfo["entry"]와 같은 모양) */
export interface MeDayEntry {
  happiness: number;
  moods: string[];
  note: string | null;
  areas: Areas | null;
  states: States | null;
  tomorrowNote: string | null;
  /** 명세 77: 일기 창의 일기(달력 낱장에 그대로). 옛 서버면 없음 */
  diary?: string | null;
}
/** 달력에 보이는 달의 하루(기록이 없어도 일진 이름은 있다) */
export interface MeDayInfo {
  ganjiKo: string;
  entry: MeDayEntry | null;
}
/** 전체 기록 목록의 한 줄 (components/DaySheet.tsx DayRecord) */
export interface MeDayRecord {
  date: string;
  ganjiKo: string;
  entry: MeDayEntry;
}
/** 가장 행복했던 날 · 힘들었던 날 (components/BestWorstDays.tsx DayCard) */
export interface MeDayCard {
  date: string;
  /** "10월 5일" */
  label: string;
  happiness: number;
  moods: string[];
  ganjiKo: string;
  faceSrc: string;
}
/** 앞으로 30일의 좋을 날 · 조심할 날 (components/BestWorstDays.tsx ForecastCard). 점수는 내보내지 않는다 */
export interface MeForecastCard {
  date: string;
  label: string;
  ganjiKo: string;
  faceSrc: string;
  /** 그날을 그렇게 본 까닭 한 줄 */
  reason: string;
}
/** 방금 저장하고 온 날의 축하(팡) 재료 — 주소에 saved가 있고 그날 기록이 있을 때만 */
export interface MeSaved {
  date: string;
  ganjiKo: string;
  ganjiHanja: string;
  cardSrc: string;
  /** "오늘" · "어제" · "10월 13일" */
  when: string;
  /** 이용 통계에 남기는 갈래 */
  whenKind: "today" | "yesterday" | "past";
  happiness: number;
  /** 지난 도장: 최근 7개 기록의 행복도(그날 제외, 최신순) */
  recentHappiness: number[];
  /** 같은 저장을 두 번 터뜨리지 않는 열쇠의 뒷부분(행복도|기분|메모|약속). 화면이 앞에 날짜 · 시각을 붙인다 */
  signatureTail: string;
  /** 명세 65: 기록 7일까지 남은 날(INSIGHT_UNLOCK_DAYS − 기록 수). 0이면 오늘 열림, 음수면 이미 열림 */
  unlockLeft: number;
  /** 명세 69: 저장한 날이 든 도장판 줄(열흘)의 진척. 이 칸이 없는 옛 서버면 팡에 줄 진척이 없다 */
  row?: RowProgress;
  /** 명세 70(뺌): 서버는 더 보내지 않는다(2026-12-17 주인 "절기를 없애줘"). 없으면 팡에 절기 도장이 없다 */
  term?: TermProgress;
  /** 명세 71: 저장한 날이 입춘 · 설날이면 그 행사 — 팡에 행사 인장(그날에 한 번, 기기 기준) */
  event?: DayEvent;
}
export interface MeView {
  /** 물음 인장 둘(기록 7일부터): 열렸는지, 남은 날 수, 문턱 */
  insight: { open: boolean; left: number; unlockDays: number };
  /** 머리의 기록 한 줄: 이번 달 기록한 날 수, 연속 기록 */
  habitThisMonth: number;
  streak: Streak;
  /** 만세력 한 판(명식 · 다섯 힘 · 용신 · 신살 · 대운) */
  chart: SajuChart;
  /** 오늘 다음 날부터 30일(다음 달 말일까지)의 좋을 날 · 조심할 날 셋씩, 달력 도장 */
  forecast: { best: MeForecastCard[]; worst: MeForecastCard[]; marks: Record<string, "best" | "worst"> };
  /** 달력: 보여 줄 달과 그 달의 날들(앞날 빼고) */
  calendar: { month: CalendarMonth; days: Record<string, MeDayInfo> };
  /** 60갑자 도장판 */
  grid: { cells: GanjiCell[]; todayIndex: number; filled: number; /** 명세 72: 지금 바퀴. 없으면(옛 서버) 첫 판 */ round?: AlbumRound };
  /** 명세 70(뺌): 서버는 더 보내지 않는다(2026-12-17 주인 "절기를 없애줘"). 없으면 4·5·6판 앱도 판을 그리지 않는다 */
  terms?: TermBoard;
  /** "자세한 통계" 서랍 */
  stats: {
    highlights: Highlights;
    fitPercent: number;
    stems: Bucket[];
    branches: Bucket[];
    elements: Bucket[];
    moods: MoodCount[];
    /** 최근 30일 · 최근 12달 */
    series: SeriesPoint[];
    yearSeries: SeriesPoint[];
    chartReady: boolean;
    unlock: Unlock | null;
    accuracy: FortuneAccuracy;
  };
  /** 글자 낱장: 열쇠 "stem:갑" · "branch:자" · "element:목" */
  glyphStates: Record<string, GlyphState>;
  /** 전체 기록(최근 것부터, 최대 400) */
  records: MeDayRecord[];
  /** "나는 언제 행복했지?" · "예상은 맞았을까?"의 답 */
  happy: HappyWhen;
  versus: ForecastVersus;
  bestDay: MeDayCard | null;
  worstDay: MeDayCard | null;
  saved: MeSaved | null;
}
/**
 * GET /api/toss/me?m=YYYY-MM&d=YYYY-MM-DD&saved=YYYY-MM-DD — 나 탭 한 장의 재료.
 * m = 달력에 보여 줄 달(없거나 잘못되면 이번 달, 다음 달까지만). d = 그날이 든 달을 보여 준다(m보다 앞선다, 앞날은 무시). saved = 방금 저장한 날(축하 재료를 같이 준다).
 */
export interface MeResponse {
  today: string;
  /** 생년월일이 없으면 null — 온보딩으로. 그때 me도 null */
  profile: ProfileView | null;
  me: MeView | null;
}

// ---------- 이용 통계 (2026-12-09, 토스 2판부터) ----------
/** 이벤트 하나. props 값은 글자 · 숫자 · 참거짓 · null만, 이름이 생년월일 · 시각 꼴이면 서버가 지운다(lib/analytics/core.ts BLOCK) */
export interface TrackEvent {
  /** 소문자 snake_case (docs/측정.md). $는 $pageview만 */
  event: string;
  props?: Record<string, string | number | boolean | null>;
  /** 일어난 때(ms, Date.now()). 없거나 하루보다 오래면 받은 때로 */
  at?: number;
}
/**
 * POST /api/toss/track — 미니앱이 모아 둔 이벤트를 보낸다. 답은 204(본문 없음).
 * 서버가 걸러 PostHog(Default project, app = "diary-toss")로 옮긴다 — lib/toss/track.ts. 1판은 부르지 않는다.
 */
export interface TrackRequest {
  events: TrackEvent[];
}
