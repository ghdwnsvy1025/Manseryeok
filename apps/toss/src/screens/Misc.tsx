// 작은 화면들: 아직 없는 화면("준비 중"), 토스 앱 밖 안내. 새 CSS 없이 이미 있는 카드 · 글자 클래스만 쓴다.
import Link from "next/link";

/** /me · /settings · /stats처럼 이 판에 아직 없는 화면 */
export function Soon() {
  return (
    <main className="flex flex-col gap-5 pt-10">
      <section className="card-frame card-light card-paper flex flex-col gap-3 px-5 py-6 text-center">
        <h1 className="font-serif text-[22px] leading-snug">준비하고 있어요</h1>
        <p className="text-[15px] text-muted">이 화면은 곧 열려요. 그동안 적은 기록은 그대로 쌓여요.</p>
        <Link href="/" className="tap text-sm text-muted underline underline-offset-4">
          오늘 화면으로
        </Link>
      </section>
    </main>
  );
}

/** 운영 빌드를 토스 앱 밖(브라우저)에서 열었을 때 */
export function OutsideToss() {
  return (
    <main className="flex flex-col gap-5 pt-10">
      <section className="card-frame card-light card-paper flex flex-col gap-3 px-5 py-6 text-center">
        <h1 className="font-serif text-[22px] leading-snug">토스 앱에서 열어 주세요</h1>
        <p className="text-[15px] text-muted break-keep">사주카우 일기는 토스 앱 안에서 열려요.</p>
      </section>
    </main>
  );
}
