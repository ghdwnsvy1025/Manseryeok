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
  note: string | null;
  states: States | null;
  tomorrowNote: string | null;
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
  news: { sameGanjiTimes: number; metCards: number; streak: number };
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
  note: string;
  tomorrowNote: string;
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
