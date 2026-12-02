// 서버(apps/diary의 /api/toss/*)의 창구를 부르는 함수들. 약속은 apps/diary/src/lib/toss/contract.ts — 타입만 가져온다.
// VITE_API_MOCK=1이면 네트워크 대신 mock.ts(메모리 안의 가짜 서버)가 답한다. 그 밖의 길(토큰·401 재시도·오류)은 똑같이 탄다.
import type {
  EntryGetResponse,
  EntrySaveRequest,
  EntrySaveResponse,
  FortuneStatusResponse,
  MeResponse,
  ProfileRequest,
  ProfileResponse,
  ProfileView,
  SessionRequest,
  SessionResponse,
  TodayResponse,
  TossError,
  VoteRequest,
} from "@/lib/toss/contract";
import { getItem, removeItem, setItem } from "../toss/storage";

export const API_BASE: string = (import.meta.env.VITE_API_BASE ?? "").replace(/\/+$/, "");
export const API_MOCK: boolean = import.meta.env.VITE_API_MOCK === "1";

/** 창구가 실패했을 때 던지는 예외 — 약속의 TossError를 담는다. status 0 = 서버에 닿지 못함 */
export class ApiError extends Error {
  readonly status: number;
  readonly body: TossError;
  constructor(status: number, body: TossError) {
    super(body.error);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
  get field(): string | undefined {
    return this.body.field;
  }
}

export type Method = "GET" | "POST" | "PUT" | "DELETE";
export interface RawResponse {
  status: number;
  json: unknown;
}
export type Transport = (method: Method, path: string, body: unknown, token: string | null) => Promise<RawResponse>;

const OFFLINE = "연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.";
const FAILED = "불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.";

const network: Transport = async (method, path, body, token) => {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/toss${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      // 쿠키를 쓰지 않는다 (약속: iOS 서드파티 쿠키 차단)
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, { error: OFFLINE });
  }
  if (res.status === 204) return { status: 204, json: null };
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* 본문 없음·JSON 아님 */
  }
  return { status: res.status, json };
};

let transport: Promise<Transport> | null = null;
function getTransport(): Promise<Transport> {
  // import.meta.env는 빌드 때 글자로 바뀐다 — 목이 꺼진 빌드에는 mock.ts와 가짜 자료가 묶이지 않는다
  if (!transport) transport = import.meta.env.VITE_API_MOCK === "1" ? import("./mock").then((m) => m.mockTransport) : Promise.resolve(network);
  return transport;
}

// ---------- 토큰 ----------
const TOKEN_KEY = "saju-toss-session";
export interface StoredSession {
  token: string;
  expiresAt: string;
  hasProfile: boolean;
}
let session: StoredSession | null = null;
let reopen: (() => Promise<void>) | null = null;
let reopening: Promise<void> | null = null;

const expired = (s: StoredSession) => !(Date.parse(s.expiresAt) > Date.now() + 30_000);

/** 기기에 남아 있는 세션(만료 전)을 메모리로 올린다. 없거나 지났으면 null */
export async function restoreSession(): Promise<StoredSession | null> {
  if (session && !expired(session)) return session;
  session = null;
  try {
    const raw = await getItem(TOKEN_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof s.token !== "string" || typeof s.expiresAt !== "string") return null;
    const stored: StoredSession = { token: s.token, expiresAt: s.expiresAt, hasProfile: Boolean(s.hasProfile) };
    if (expired(stored)) return null;
    session = stored;
    return stored;
  } catch {
    return null;
  }
}
/** 생년월일을 넣었다·지웠다 — 다음에 열 때 온보딩으로 갈지 정하는 값 */
export function rememberHasProfile(hasProfile: boolean): void {
  if (!session || session.hasProfile === hasProfile) return;
  session = { ...session, hasProfile };
  void setItem(TOKEN_KEY, JSON.stringify(session));
}
export function knownHasProfile(): boolean {
  return Boolean(session?.hasProfile);
}
export async function clearSession(): Promise<void> {
  session = null;
  await removeItem(TOKEN_KEY);
}
/** 401을 받았을 때 세션을 다시 여는 방법 (toss/session.ts가 꽂는다 — 서로 물고 들어가는 import를 피한다) */
export function setReopener(fn: () => Promise<void>): void {
  reopen = fn;
}

async function call<T>(method: Method, path: string, body?: unknown, opts: { auth?: boolean; retried?: boolean } = {}): Promise<T> {
  const auth = opts.auth !== false;
  const send = await getTransport();
  // 만료 시각이 지난 토큰은 보내 보지 않고 먼저 다시 연다
  if (auth && (!session || expired(session)) && reopen && !opts.retried) await reopenOnce();
  let res: RawResponse;
  try {
    res = await send(method, path, body, auth ? (session?.token ?? null) : null);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("창구 호출 실패", method, path, e);
    throw new ApiError(0, { error: OFFLINE });
  }
  // 401이면 세션을 한 번 다시 열고 같은 요청을 한 번만 더 보낸다
  if (res.status === 401 && auth && reopen && !opts.retried) {
    await reopenOnce();
    return call<T>(method, path, body, { ...opts, retried: true });
  }
  if (res.status >= 200 && res.status < 300) return res.json as T;
  const j = res.json as Partial<TossError> | null;
  throw new ApiError(res.status, { error: typeof j?.error === "string" && j.error ? j.error : FAILED, ...(typeof j?.field === "string" ? { field: j.field } : {}) });
}

/** 여러 창구가 한꺼번에 401을 받아도 세션은 한 번만 다시 연다 */
function reopenOnce(): Promise<void> {
  if (!reopen) return Promise.resolve();
  if (!reopening) {
    session = null;
    reopening = reopen().finally(() => {
      reopening = null;
    });
  }
  return reopening;
}

const qs = (o: Record<string, string | undefined>): string => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};

// ---------- 창구 ----------
/** POST /session — 받은 토큰을 메모리와 기기 저장소에 둔다 */
export async function openSession(req: SessionRequest): Promise<SessionResponse> {
  const res = await call<SessionResponse>("POST", "/session", req, { auth: false });
  session = { token: res.token, expiresAt: res.expiresAt, hasProfile: res.hasProfile };
  await setItem(TOKEN_KEY, JSON.stringify(session));
  return res;
}
export const getToday = () => call<TodayResponse>("GET", "/today");
export const getFortuneStatus = (date: string, fingerprint: string) => call<FortuneStatusResponse>("GET", `/fortune-status${qs({ date, fingerprint })}`);
/** POST /vote — 약속에 응답 본문이 정해져 있지 않아 읽지 않는다 */
export const vote = async (req: VoteRequest): Promise<void> => {
  await call<unknown>("POST", "/vote", req);
};
/** GET /me — 나 탭 한 장의 재료. m = 달력의 달, d = 그날이 든 달, saved = 방금 저장한 날(축하 재료) */
export const getMe = (q: { m?: string; d?: string; saved?: string } = {}) => call<MeResponse>("GET", `/me${qs(q)}`);
export const getEntry = (date?: string) => call<EntryGetResponse>("GET", `/entry${qs({ date })}`);
export const saveEntry = (req: EntrySaveRequest) => call<EntrySaveResponse>("PUT", "/entry", req);
export const deleteEntry = async (date: string): Promise<void> => {
  await call<null>("DELETE", `/entry${qs({ date })}`);
};
/** GET /profile — 아직 없으면(404) null */
export async function getProfile(): Promise<ProfileView | null> {
  try {
    const p = await call<ProfileView>("GET", "/profile");
    rememberHasProfile(true);
    return p;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      rememberHasProfile(false);
      return null;
    }
    throw e;
  }
}
export async function saveProfile(req: ProfileRequest): Promise<ProfileResponse> {
  const p = await call<ProfileResponse>("PUT", "/profile", req);
  rememberHasProfile(true);
  return p;
}
/** DELETE /account — 지운 뒤 이 기기의 토큰도 버린다 */
export async function deleteAccount(): Promise<void> {
  await call<null>("DELETE", "/account");
  await clearSession();
}
