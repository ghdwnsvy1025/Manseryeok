// 기기에 남겨 둘 작은 값(세션 토큰, AI 고지 확인). 토스 앱 안이면 SDK의 Storage, 밖이면 localStorage, 둘 다 안 되면 메모리.
const mem = new Map<string, string>();

/** SDK가 스스로 보는 것과 같은 기준 — 토스 앱의 웹뷰에만 이 다리가 있다 (SDK: "ReactNativeWebView == null → 웹뷰 환경이 아니에요") */
export function inTossApp(): boolean {
  return typeof window !== "undefined" && (window as { ReactNativeWebView?: unknown }).ReactNativeWebView != null;
}

/** 다리가 답하지 않을 때 화면이 멈춰 있지 않게 */
export function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what}: ${ms}ms 안에 답이 없어요`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export const loadSdk = () => import("@apps-in-toss/web-framework");

export async function getItem(key: string): Promise<string | null> {
  if (mem.has(key)) return mem.get(key)!;
  let v: string | null = null;
  if (inTossApp()) {
    try {
      const { Storage } = await loadSdk();
      v = await withTimeout(Storage.getItem(key), 3000, "Storage.getItem");
    } catch (e) {
      console.warn("토스 저장소 읽기 실패", e);
    }
  } else {
    try {
      v = window.localStorage.getItem(key);
    } catch {
      /* 저장소 없음 */
    }
  }
  if (v !== null) mem.set(key, v);
  return v;
}

export async function setItem(key: string, value: string): Promise<void> {
  mem.set(key, value);
  if (inTossApp()) {
    try {
      const { Storage } = await loadSdk();
      await withTimeout(Storage.setItem(key, value), 3000, "Storage.setItem");
    } catch (e) {
      console.warn("토스 저장소 쓰기 실패", e);
    }
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 저장소 없음 — 메모리에만 */
  }
}

export async function removeItem(key: string): Promise<void> {
  mem.delete(key);
  if (inTossApp()) {
    try {
      const { Storage } = await loadSdk();
      await withTimeout(Storage.removeItem(key), 3000, "Storage.removeItem");
    } catch (e) {
      console.warn("토스 저장소 지우기 실패", e);
    }
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* 저장소 없음 */
  }
}
