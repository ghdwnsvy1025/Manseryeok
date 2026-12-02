// 오늘 화면 ← apps/diary/src/app/page.tsx. 구조·클래스·글귀는 그대로, 서버가 하던 자료 읽기만 getToday()로 바꿨다.
// 뺀 것: RememberAccount(익명 계정 복구용) · LinkPromptCard(Google 연결 안내) — 앱인토스는 토스 로그인만 쓴다.
import { useEffect } from "react";
import Link from "next/link";
import { BRANCH_META, STEM_META, type StemHanja } from "@saju/engine";
import ErrorScreen from "@/app/error";
import { FortuneCard } from "@/components/FortuneCard";
import { FortunePending } from "@/components/FortunePending";
import { PageSkeleton } from "@/components/PageSkeleton";
import { TodayEntryCard } from "@/components/TodayEntryCard";
import { TomorrowNote } from "@/components/TomorrowNote";
import { characterOfGanji } from "@/lib/character";
import { formatKoreanDate, todayKST } from "@/lib/time";
import { getToday, rememberHasProfile } from "../api/client";
import { navigate } from "../router";
import { savedJustNow } from "../shims/actions";
import { noticePending } from "../toss/session";
import { useLoad } from "./useLoad";

/** 간지 한자 두 글자를 각자 오행 색으로 — page.tsx의 HanjaByElement와 같다(그 파일 안에만 있어 가져올 수 없다) */
const EL_TEXT: Record<string, string> = { wood: "text-el-wood", fire: "text-el-fire", earth: "text-el-earth", metal: "text-el-metal", water: "text-el-water" };
function HanjaByElement({ hanja, label }: { hanja: string; label: string }) {
  const [s, b] = [...hanja];
  const se = STEM_META[s as StemHanja]?.element;
  const be = BRANCH_META[b as keyof typeof BRANCH_META]?.element;
  return (
    <span className="medal-pair__hanja" lang="zh-Hant" aria-label={label}>
      <span className={se ? EL_TEXT[se] : undefined}>{s}</span>
      <span className={be ? EL_TEXT[be] : undefined}>{b}</span>
    </span>
  );
}

/** 한지 카드 공통 — 키트 테두리(card-frame) 위에 카드 종이(card-paper) */
const card = "card-frame card-light card-paper p-5";
/** 금색 면 버튼 — 화면에 하나만 */
const goldButton = "gold-plate mt-5 flex h-14 items-center justify-center rounded-xl text-[17px] font-bold text-gold-ink";

export function Today() {
  const { data, error, retry } = useLoad(getToday, "today");

  // 생년월일이 없으면 먼저 받는다. 처음 온 사람이 AI 고지를 아직 안 봤으면 운세보다 먼저 보인다
  const needOnboarding = Boolean(data && !data.profile);
  const needNotice = Boolean(data?.profile) && noticePending();
  useEffect(() => {
    if (!data) return;
    rememberHasProfile(Boolean(data.profile));
    if (needOnboarding) navigate("/onboarding?next=/", "replace");
    else if (needNotice) navigate("/welcome/notice", "replace");
  }, [data, needOnboarding, needNotice]);

  if (error) return <ErrorScreen error={error} reset={retry} />;
  if (!data || !data.profile || needNotice) return <PageSkeleton title={data?.dateLabel ?? formatKoreanDate(todayKST())} cards={2} />;

  const { today, ganji, profile, entry, gap, fortune } = data;
  const carry = data.carryDate;
  const me = characterOfGanji(profile.dayGanjiKo);
  const todayAnimal = characterOfGanji(ganji.ko).animal;
  const fortuneDateLabel = data.dateLabel.replace(/\s*\S+요일$/, "");

  const fortuneCard =
    fortune?.status === "ready" ? (
      <FortuneCard fortune={fortune.content} dateLabel={fortuneDateLabel} ganjiKo={ganji.ko} canVote vote={fortune.vote} defaultOpen={data.fortuneDefaultOpen} version={data.fortuneVersion} variant="seal" theme="blend" recall={data.recall} />
    ) : fortune ? (
      // 만드는 중: 3초마다 fortune-status를 묻고(shims/actions.ts fortuneReadyAction), ready가 되면 router.refresh() → getToday를 다시 읽는다
      <FortunePending character={profile.characterSrc} date={today} fingerprint={fortune.fingerprint} />
    ) : null;

  const writeCard = entry ? (
    <TodayEntryCard
      entry={entry}
      today={today}
      ganjiKo={ganji.ko}
      sameGanjiTimes={data.news.sameGanjiTimes}
      metCards={data.news.metCards}
      streak={data.news.streak}
      // 이 판은 저장하면 오늘로 돌아온다(나 화면이 아직 없다) — 방금 저장했으면 "저장했어요" 한 줄
      justSaved={savedJustNow(today)}
      below={
        gap?.kind === "yesterday" ? (
          <p className="missed-line">
            어제는 비어 있어요.{" "}
            <Link href={`/write?date=${gap.date}`} className="missed-line__link">
              어제 것도 남기기
            </Link>
          </p>
        ) : undefined
      }
    />
  ) : (
    <section className={card}>
      {gap?.kind === "long" && <p className="missed-line missed-line--back">오랜만이에요. 오늘부터 다시 쌓아요</p>}
      <h2 className="font-serif text-[24px] leading-snug">{carry ? "어젯밤 하루, 어땠어요?" : "오늘 하루, 어땠어요?"}</h2>
      <p className="mt-2 text-[15px] text-muted">{carry ? "자정이 지났지만 아직 어젯밤이에요. 어제 날짜로 남겨요." : "행복도 하나만 골라도 돼요. 30초면 끝나요."}</p>
      {/* 금색 면 버튼은 화면에 하나 — 이것 */}
      <Link href="/write" className={goldButton}>
        {carry ? "어젯밤 기록하기" : "오늘 기록하기"}
      </Link>
      {gap?.kind === "yesterday" && (
        <p className="missed-line">
          어제는 비어 있어요.{" "}
          <Link href={`/write?date=${gap.date}`} className="missed-line__link">
            어제 것도 남기기
          </Link>
        </p>
      )}
    </section>
  );

  return (
    <main className="flex flex-col gap-5">
      <header className="flex flex-col items-center text-center">
        <h1 className="today-date">{data.dateLabel}</h1>
        <div className="medal-pair" aria-label={`나 ${profile.dayGanjiKo} × 오늘 ${ganji.ko}`}>
          <span className="medal-pair__item">
            <span className="medal medal--me" title={`내 일주 캐릭터 ${profile.dayGanjiKo}(${me.animal})`}>
              <img src={profile.faceSrc} alt={`내 캐릭터 ${profile.dayGanjiKo} ${me.animal}`} width={100} height={100} data-ganji={profile.dayGanjiKo} />
              <span className="medal__frame" aria-hidden />
            </span>
            <span className="medal-pair__label">
              <span className="medal-pair__who">나</span>
              <HanjaByElement hanja={profile.dayGanjiHanja} label={profile.dayGanjiKo} />
            </span>
          </span>
          <span aria-hidden className="medal-pair__x">
            ×
          </span>
          <span className="medal-pair__item">
            <span className="medal medal--today" title={`오늘 일진 캐릭터 ${ganji.ko}(${todayAnimal})`}>
              <img src={ganji.faceSrc} alt={`오늘 ${ganji.ko}일 캐릭터 ${todayAnimal}`} width={100} height={100} data-ganji={ganji.ko} />
              <span className="medal__frame" aria-hidden />
            </span>
            <span className="medal-pair__label">
              <span className="medal-pair__who">오늘</span>
              <HanjaByElement hanja={ganji.hanja} label={ganji.ko} />
            </span>
          </span>
        </div>
      </header>

      {/* 어젯밤의 내가 남긴 쪽지: 오늘 처음 열 때 펼쳐지고, 그 뒤엔 접힌 띠 */}
      {data.yesterdayNote && <TomorrowNote date={today} text={data.yesterdayNote} />}
      {/* 순서 고정: 운세 카드가 늘 위, 기록 카드가 아래 */}
      {fortuneCard}
      {writeCard}
    </main>
  );
}
