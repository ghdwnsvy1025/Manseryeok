// 내 카드 공개 ← apps/diary/src/app/welcome/page.tsx. AI 고지는 이 앞의 첫 소개(Intro.tsx, 명세 56)에서 이미 확인했다.
// 원래 화면의 "낮/밤/쌓이면" 세 줄은 뺐다 — 소개 세 장과 겹친다. 여기는 카드 공개에만 집중한다.
import { useEffect } from "react";
import ErrorScreen from "@/app/error";
import { PageSkeleton } from "@/components/PageSkeleton";
import { SaveBurst } from "@/components/SaveBurst";
import { OnboardingDoneTrack } from "@/components/track/OnboardingDoneTrack";
import { TrackedLink } from "@/components/track/TrackedLink";
import { getProfile } from "../api/client";
import { navigate } from "../router";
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
      </div>
      {/* 금색 면 버튼 — 이 화면에 하나. 자동 이동 없음 */}
      <TrackedLink event="welcome_start_click" href="/" className={`burst-text burst-text--late ${goldLink}`}>
        오늘 운세 보기
      </TrackedLink>
    </main>
  );
}
