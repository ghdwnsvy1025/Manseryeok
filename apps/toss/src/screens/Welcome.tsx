// 내 카드 공개 ← apps/diary/src/app/welcome/page.tsx. 그리고 그 흐름 안의 한 화면: AI 고지(AiNotice).
import { useEffect } from "react";
import ErrorScreen from "@/app/error";
import { PageSkeleton } from "@/components/PageSkeleton";
import { SaveBurst } from "@/components/SaveBurst";
import { OnboardingDoneTrack } from "@/components/track/OnboardingDoneTrack";
import { TrackedLink } from "@/components/track/TrackedLink";
import { getProfile } from "../api/client";
import { navigate } from "../router";
import { markNoticeDone, noticePending } from "../toss/session";
import { useLoad } from "./useLoad";

const goldLink = "gold-plate flex h-14 w-full max-w-[320px] items-center justify-center rounded-xl text-[17px] font-bold text-gold-ink";

export function Welcome() {
  const { data, error, retry } = useLoad(async () => ({ profile: await getProfile() }), "welcome");
  const missing = Boolean(data && !data.profile);
  useEffect(() => {
    if (missing) navigate("/onboarding", "replace");
  }, [missing]);

  if (error) return <ErrorScreen error={error} reset={retry} />;
  if (!data?.profile) return <PageSkeleton title="내 카드" cards={1} />;
  const me = data.profile;
  // 처음 온 사람은 운세를 보기 전에 AI 고지를 한 번 거친다 (앱인토스: 생성형 AI는 처음 쓸 때 고지)
  const toNotice = noticePending();

  return (
    <main className="flex min-h-[calc(100dvh-7rem)] flex-col items-center justify-start gap-7 overflow-clip pt-12 pb-6 text-center">
      {/* 실루엣 → 1.2초 뒤 팡 → 정사각 카드. 글·버튼(.burst-text)은 실루엣 동안 CSS가 숨긴다 */}
      <SaveBurst mode="reveal" ganjiKo={me.dayGanjiKo} cardSrc={me.cardSrc} characterSrc={me.characterSrc} />
      <OnboardingDoneTrack />
      <div className="burst-text px-2">
        <h1 className="font-serif text-[24px] leading-snug break-keep">
          당신의 카드는 <span className="text-ganji">{me.dayGanjiKo}일</span> 카드예요
        </h1>
        <p className="mt-2 text-[16px] leading-[1.6] text-muted break-keep">
          {me.dayGanjiKo}({me.dayGanjiHanja}) = 태어난 날의 간지예요
        </p>
        <p className="mt-1 text-[16px] leading-[1.6] text-muted break-keep">60갑자 중 당신의 날이에요</p>
        <dl className="day-flow">
          <dt className="day-flow__head">낮</dt>
          <dd className="day-flow__text">오늘 운세를 읽어요</dd>
          <dt className="day-flow__head">밤</dt>
          <dd className="day-flow__text">
            행복도 하나, 한 줄이면 돼요<span className="day-flow__aside">30초</span>
          </dd>
          <dt className="day-flow__head">쌓이면</dt>
          <dd className="day-flow__text">내가 어떤 날에 행복했는지 보여요</dd>
        </dl>
      </div>
      {/* 금색 면 버튼 — 이 화면에 하나. 자동 이동 없음 */}
      <TrackedLink event="welcome_start_click" href={toNotice ? "/welcome/notice" : "/"} replace={toNotice} className={`burst-text burst-text--late ${goldLink}`}>
        오늘 운세 보기
      </TrackedLink>
    </main>
  );
}

/**
 * AI 고지 — 처음 온 사람에게 운세를 보여 주기 전에 한 번. 진입하자마자 뜨는 바텀시트가 아니라 온보딩 → 환영 흐름 안의 한 화면이다.
 * 새 CSS 없이 이미 있는 카드 · 금색 버튼 클래스만 쓴다 (모양 다듬기는 디자인 쪽).
 */
export function AiNotice() {
  return (
    <main className="flex min-h-[calc(100dvh-7rem)] flex-col items-center justify-center gap-7 pb-6 text-center">
      <section className="card-frame card-light card-paper flex w-full flex-col gap-3 px-5 py-7">
        <p className="text-sm text-muted">운세를 보기 전에</p>
        <h1 className="font-serif text-[24px] leading-snug break-keep">오늘의 운세는 AI가 쓴 글이에요</h1>
        <p className="text-[16px] leading-[1.7] text-muted break-keep">오늘의 운세는 사주 계산을 바탕으로 AI가 쓴 글이에요. 재미와 참고로 봐 주세요.</p>
      </section>
      <button
        type="button"
        className={goldLink}
        onClick={() => {
          markNoticeDone();
          navigate("/");
        }}
      >
        확인
      </button>
    </main>
  );
}
