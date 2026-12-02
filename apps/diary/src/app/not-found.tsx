import Link from "next/link";

/** 없는 주소 (2026-12-02). 전에는 Next 기본 영어 404가 나왔다. 모양은 이미 있는 클래스만 쓴다 */
export default function NotFound() {
  return (
    <main className="flex flex-col gap-5 pt-10">
      <section className="card-frame card-light card-paper flex flex-col gap-3 px-5 py-6 text-center">
        <h1 className="font-serif text-[22px] leading-snug">없는 화면이에요</h1>
        <p className="text-[15px] text-muted">주소가 바뀌었거나 잘못 들어왔어요.</p>
        <Link href="/" className="gold-plate mt-2 flex h-13 items-center justify-center rounded-xl text-[16px] font-bold text-gold-ink">
          오늘 화면으로
        </Link>
      </section>
    </main>
  );
}
