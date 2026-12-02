import { useCallback, useEffect, useRef, useState } from "react";
import { useRefreshTick } from "../router";

export interface Loaded<T> {
  data: T | null;
  error: Error | null;
  /** 오류 화면의 "다시 시도" */
  retry: () => void;
}

/**
 * 화면이 열릴 때 창구를 한 번 부른다 (서버 컴포넌트가 하던 자료 읽기 자리).
 * router.refresh()가 불리면 다시 읽되, 이미 그린 자료는 새 자료가 올 때까지 그대로 둔다(화면이 깜빡이지 않는다).
 * 다시 읽기가 실패하면 그려 둔 화면을 지키고, 처음 읽기가 실패했을 때만 오류를 낸다.
 */
export function useLoad<T>(load: () => Promise<T>, key: string): Loaded<T> {
  const tick = useRefreshTick();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; data: T | null; error: Error | null }>({ key, data: null, error: null });
  const fn = useRef(load);
  fn.current = load;

  useEffect(() => {
    let alive = true;
    fn.current().then(
      (data) => {
        if (alive) setState({ key, data, error: null });
      },
      (e: unknown) => {
        if (!alive) return;
        const error = e instanceof Error ? e : new Error(String(e));
        setState((cur) => {
          if (cur.key === key && cur.data !== null) {
            console.warn("다시 읽기 실패 — 그려 둔 화면을 그대로 둔다", error);
            return cur;
          }
          return { key, data: null, error };
        });
      },
    );
    return () => {
      alive = false;
    };
  }, [key, tick, attempt]);

  const retry = useCallback(() => {
    setState({ key, data: null, error: null });
    setAttempt((n) => n + 1);
  }, [key]);

  // 열쇠(주소)가 바뀌면 앞 화면의 자료를 보이지 않는다
  if (state.key !== key) return { data: null, error: null, retry };
  return { data: state.data, error: state.error, retry };
}
