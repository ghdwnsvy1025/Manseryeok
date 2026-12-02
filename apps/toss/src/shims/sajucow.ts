// apps/diary/src/lib/sajucow.ts 자리 (바이럴 사이트 sajucow.com · 유료 풀이 · 카카오 채널로 가는 주소).
// 앱인토스는 미니앱 밖으로 내보내는 링크와 자사 서비스 유도를 허용하지 않는다 — 주소를 전부 비워 묶음에 바깥 주소가 들어가지 않게 한다.
// 이 주소를 쓰는 조각(만세력 낱장의 "사주카우에서 더 보기" 칸)은 styles.css가 통째로 숨긴다.
export const SAJUCOW_ORIGIN = "";
export const KAKAO_CHANNEL_URL = "";
export const PAID_PRICE = 0;
export function sajucowCardUrl(_ganjiKo?: string, _at?: string): string {
  return "";
}
export function sajucowHomeUrl(_at?: string): string {
  return "";
}
export function sajucowReadingUrl(_at?: string): string {
  return "";
}
/** 결제가 열렸는지 묻지 않는다 — 늘 닫힘 */
export async function paidReadingOpen(): Promise<boolean> {
  return false;
}
