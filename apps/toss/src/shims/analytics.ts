// 시험용 대역: 이용 통계는 아직 붙이지 않는다(토스 Analytics SDK 또는 PostHog — 허용 여부 확인 뒤)
export function track(event: string, props?: Record<string, unknown>): void {
  if (import.meta.env.DEV) console.debug("[track]", event, props ?? {});
}
export function trackPageview(): void {}
export function syncAuth(): void {}
