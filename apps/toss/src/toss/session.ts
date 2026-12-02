// 토스 사용자 식별키로 우리 서버의 세션을 연다.
//   토스 앱 안: SDK의 User.createAnonymousKeyAuthCode()가 준 1회용 코드 → openSession({ authCode })
//   토스 앱 밖: 개발 빌드(MODE가 production이 아닐 때)에서만 openSession({ devKey }) — 기기마다 한 번 만든 임의 값.
//              운영 빌드에서는 OutsideTossError → "토스 앱에서 열어 주세요" 화면.
import type { SessionResponse } from "@/lib/toss/contract";
import { API_MOCK, openSession, restoreSession, setReopener } from "../api/client";
import { getItem, inTossApp, loadSdk, removeItem, setItem, withTimeout } from "./storage";

/** 운영 빌드를 토스 앱 밖(브라우저)에서 열었다 */
export class OutsideTossError extends Error {
  constructor() {
    super("토스 앱 밖");
    this.name = "OutsideTossError";
  }
}

export interface SessionInfo {
  hasProfile: boolean;
  isNew: boolean;
}

/** `vite build`(기본 production)에서는 false. `vite`(dev)·`vite build --mode development`에서만 true */
const DEV_AUTH = import.meta.env.MODE !== "production";
const DEV_KEY = "saju-toss-dev-key";

async function devKey(): Promise<string> {
  let key = await getItem(DEV_KEY);
  if (!key) {
    key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    await setItem(DEV_KEY, key);
  }
  return key;
}

async function open(): Promise<SessionResponse> {
  let code: string | null = null;
  let sdkError: unknown = null;
  try {
    const { User } = await loadSdk();
    // 응답: { code, expiresIn } (SDK 3.12.1 index.d.ts의 CreateAnonymousKeyAuthCodeResponse)
    const r = await withTimeout(User.createAnonymousKeyAuthCode(), 10_000, "User.createAnonymousKeyAuthCode");
    code = r.code;
  } catch (e) {
    sdkError = e;
  }
  if (code) return openSession({ authCode: code });
  if (!inTossApp()) {
    if (DEV_AUTH) return openSession({ devKey: await devKey() });
    throw new OutsideTossError();
  }
  // 토스 앱 안인데 코드를 못 받았다 — 앱 밖 안내가 아니라 "다시 시도"로
  console.error("토스 인증 코드 발급 실패", sdkError);
  throw new Error("토스 인증 코드를 받지 못했어요");
}

// ---------- AI 고지 (앱인토스: 생성형 AI는 처음 쓸 때 한 번 알린다) ----------
// 서버가 "이번에 새로 만든 사용자"(isNew)라고 한 기기에 pending을 적어 두고, 고지 화면에서 확인을 누르면 done.
// 처음 온 날 온보딩 도중에 닫고 다음에 다시 와도(그때는 isNew가 아니다) 고지를 건너뛰지 않게 기기에 남긴다.
const NOTICE_KEY = "saju-toss-ai-notice";
let notice: string | null = null;

export function noticePending(): boolean {
  return notice === "pending";
}
export function markNoticeDone(): void {
  notice = "done";
  void setItem(NOTICE_KEY, "done");
}

let current: SessionInfo | null = null;
export function sessionInfo(): SessionInfo | null {
  return current;
}

/** "모두 지우기" 뒤: 이 기기에 남긴 기억(AI 고지를 봤다는 표시)을 지운다. 토큰은 client.deleteAccount가 버린다 */
export async function forgetDevice(): Promise<void> {
  notice = null;
  current = null;
  await removeItem(NOTICE_KEY);
}

async function noteOpened(res: SessionResponse): Promise<SessionInfo> {
  if (res.isNew) {
    notice = "pending";
    await setItem(NOTICE_KEY, "pending");
  }
  current = { hasProfile: res.hasProfile, isNew: res.isNew };
  return current;
}

/** 앱이 뜰 때 한 번. 기기에 만료 전 토큰이 있으면 그대로 쓰고(서버 왕복 없음), 없으면 새로 연다 */
export async function startSession(): Promise<SessionInfo> {
  setReopener(async () => {
    await noteOpened(await open());
  });
  notice = await getItem(NOTICE_KEY);
  // 목은 새로 고칠 때마다 처음 상태로 돌아간다 — 지난 실행의 토큰을 믿지 않는다
  const stored = API_MOCK ? null : await restoreSession();
  if (stored) {
    current = { hasProfile: stored.hasProfile, isNew: false };
    return current;
  }
  return noteOpened(await open());
}
