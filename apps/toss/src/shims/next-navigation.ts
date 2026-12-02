// 시험용 대역: next/navigation 자리
export function useRouter() {
  return { push: (u: string) => (window.location.href = u), replace: (u: string) => window.location.replace(u), refresh: () => {}, back: () => window.history.back(), prefetch: () => {} };
}
export function usePathname(): string {
  return window.location.pathname;
}
export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}
export function redirect(u: string): never {
  window.location.href = u;
  throw new Error("redirect");
}
