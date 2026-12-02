// next/navigation 자리 — 해시 라우터(router.ts)에 잇는다
import { useMemo } from "react";
import { navigate, refresh, useRoute } from "../router";

// 같은 객체를 돌려준다 — FortunePending 등이 router를 effect 의존값으로 쓴다
const router = {
  push: (u: string) => navigate(u, "auto"),
  replace: (u: string) => navigate(u, "replace"),
  refresh: () => refresh(),
  back: () => window.history.back(),
  prefetch: (_u: string) => {},
};
export function useRouter() {
  return router;
}
export function usePathname(): string {
  return useRoute().path;
}
export function useSearchParams(): URLSearchParams {
  const { search } = useRoute();
  return useMemo(() => new URLSearchParams(search), [search]);
}
export function redirect(u: string): never {
  navigate(u, "replace");
  throw new Error("redirect");
}
