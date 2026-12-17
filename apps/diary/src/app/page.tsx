import { gapNotice } from "@/lib/gap";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Booting } from "@/components/Booting";
import { SettingsGear } from "@/components/CornerButton";
import { FortuneCard } from "@/components/FortuneCard";
import { recallOf } from "@/lib/fortune/recall";
import { FortunePending } from "@/components/FortunePending";
import { LinkPromptCard } from "@/components/LinkPromptCard";
import { RememberAccount } from "@/components/RememberAccount";
import { TomorrowNote } from "@/components/TomorrowNote";
import { TodayEntryCard } from "@/components/TodayEntryCard";
import { YearFlowCard } from "@/components/YearFlowCard";
import { yearFlowOf } from "@/lib/saju/yearFlow";
import { getUser } from "@/lib/supabase/server";
import { birthProfileOf, getEntry, getFortuneVote, getLinkPromptState, getSajuProfile, listEntriesForStats, readFortuneCacheRow } from "@/lib/db";
import { characterOf, characterOfGanji } from "@/lib/character";
import { FORTUNE_VERSION, cachedFortuneContent, fingerprint, getTodayFortune, type FortuneRequest } from "@/lib/fortune";
import { withLivePersonal } from "@/lib/fortune/live";
import { dayGanji } from "@/lib/ganji";
import { BRANCH_META, STEM_META, type StemHanja } from "@saju/engine";

/** 간지 한자 두 글자를 각자 오행 색으로 (v3.13, 나 화면 나무패와 같은 규칙). 색은 globals.css text-el-* */
const EL_TEXT: Record<string, string> = { wood: "text-el-wood", fire: "text-el-fire", earth: "text-el-earth", metal: "text-el-metal", water: "text-el-water" };
// 명세 59 9번 → 66: 한자만으로는 못 읽는 사람이 많다 — 한자 바로 아래 한글 읽기(을사 · 을묘) 15px 먹색.
// 한자는 그림처럼 남고(보조 기술에는 숨김) 읽는 이름은 한글 줄이 맡는다
function HanjaByElement({ hanja, label }: { hanja: string; label: string }) {
  const [s, b] = [...hanja];
  const se = STEM_META[s as StemHanja]?.element;
  const be = BRANCH_META[b as keyof typeof BRANCH_META]?.element;
  return (
    <>
      <span className="medal-pair__hanja" lang="zh-Hant" aria-hidden>
        <span className={se ? EL_TEXT[se] : undefined}>{s}</span>
        <span className={be ? EL_TEXT[be] : undefined}>{b}</span>
      </span>
      <span className="medal-pair__ko">{label}</span>
    </>
  );
}
import { shouldShowLinkPrompt } from "@/lib/linkPrompt";
import { streakOf } from "@/lib/stats/extra";
import { dayQuestionOf, lookBackDateOf, lookBackOf } from "@/lib/stats/question";
import { DayQuestion } from "@/components/DayQuestion";
import { albumRoundOfIndexes } from "@/lib/stats/ganji";
import { todayCueOf } from "@/lib/stats/cue";
import { nightCarryDate } from "@/lib/writeNav";
import { addDays, formatKoreanDate, hourKST, todayKST } from "@/lib/time";

export const dynamic = "force-dynamic";
/** 운세 생성(모델 호출 20초 타임아웃 × 최대 3회, 전체 40초 기한)이 응답 뒤(after)에도 끊기지 않게 함수 수명을 늘린다. SDK 옵션은 fortune/llm.ts CLIENT_OPTIONS (A-2) */
export const maxDuration = 60;

/** 한지 카드 공통 — 키트 테두리(card-frame) 위에 카드 종이(card-paper) */
const card = "card-frame card-light card-paper p-5";
/** 금색 면 버튼 — 키트 gold-wash. 화면에 하나만. 늘 56px (v3.1에서 밤 분기 삭제) */
const goldButton = "gold-plate mt-5 flex h-14 items-center justify-center rounded-xl text-[17px] font-bold text-gold-ink";

/**
 * 캐시가 없는(또는 지문이 다른) 날의 운세 생성 — 응답 안에서 기다리지 않는다 (2026-10-23).
 * 여기서 시작만 하고 `after()`로 응답이 끝난 뒤에도 함수가 살아 있게 둔다. 화면은 바로 내려가고,
 * 그 자리의 FortunePending(클라이언트)이 몇 초마다 캐시가 생겼는지 물어 생기면 refresh → FortuneCard.
 * 전엔 Suspense 스트리밍으로 같은 응답 안에서 기다렸다 — 모델이 느린 날(재시도·검수까지 40초)은 응답이
 * 그만큼 열려 있어 첫 진입이 그 뒤로 밀리고, 중간에 끊기면 운세 자리가 빈 채 남았다.
 * 같은 사람·같은 날 요청은 fortune/index.ts의 inFlight가 모델을 한 번만 부르게 묶는다.
 */
function startFortune(req: FortuneRequest): void {
  const running = getTodayFortune(req).then(
    () => undefined,
    (e) => console.error("오늘 운세", e),
  );
  after(() => running);
}

/** 2026-10-24: 저장 뒤 팡·"저장했어요"는 나 탭(me/page.tsx)으로 옮겼다 — 저장하면 거기 달력·그래프로 간다. 이 화면은 ?saved를 더 받지 않는다 */
export default async function TodayPage() {
  const today = todayKST();
  const ganji = dayGanji(today);
  const hour = hourKST();
  // 밤에는 운세를 접어 두고 기록을 먼저 보이게 한다 (화면 색은 시간과 무관 — v3.1). 기록이 하나도 없는 사람은 늘 펼친다
  const night = hour >= 18 || hour < 5;

  const { supabase, user } = await getUser();
  // 세션이 아직 없는 첫 요청: 뼈대만 그리고 AnonBoot를 기다린다. 리디렉트하지 않는다 (B2)
  if (!user) return <Booting title={formatKoreanDate(today)} cards={2} />;

  // 한 단계에 전부 읽는다 — 운세 캐시 행·투표도 여기서. 캐시가 맞으면 Suspense 없이 바로 그린다 (전수조사 A-2·3)
  const [profile, entry, yesterdayEntry, entries, linkState, cachedRow, vote] = await Promise.all([
    getSajuProfile(supabase, user.id),
    getEntry(supabase, user.id, today),
    // 어젯밤의 내가 남긴 쪽지 (2026-10-31) — 어제 기록의 tomorrow_note
    getEntry(supabase, user.id, addDays(today, -1)),
    listEntriesForStats(supabase, user.id),
    getLinkPromptState(supabase, user.id),
    readFortuneCacheRow(supabase, user.id, today),
    getFortuneVote(supabase, user.id, today),
  ]);
  // 생년월일이 없으면 먼저 받는다 — /write·/me와 같은 규칙 (B1). 오늘 화면 안에서 폼을 그리지 않는다
  if (!profile) redirect("/onboarding?next=/");

  // 내 캐릭터 = 일주 (톤 v3.3)
  const myCharacter = characterOf(profile.pillars);
  /** 내 일주 한자 ("己丑") — 머리 캐릭터 라벨 (v3.10: 한자만) */
  const myHanja = `${profile.pillars.day.stem}${profile.pillars.day.branch}`;
  // 오늘 일진 캐릭터 — 머리의 두 번째 메달 (v3.6)
  const todayCharacter = characterOfGanji(ganji.ko);

  const showLinkPrompt =
    Boolean(entry) && shouldShowLinkPrompt({ isAnonymous: Boolean(user.is_anonymous), entryCount: entries.length, promptCount: linkState.promptCount });

  const fortuneDateLabel = formatKoreanDate(today).replace(/\s*\S+요일$/, "");

  const defaultOpen = !night || entries.length === 0;
  // 캐시 히트: 기다릴 것이 없으니 바로 카드. 미스(또는 지문 불일치): 생성은 응답 뒤에 돌리고(startFortune) 자리엔 로딩 카드
  // B5: 캐시는 날짜 단위라 오늘 저장한 기록이 "내 기록으로 본 오늘"에 없다. 내 기록 블록·맞춤도만 현재 기록으로 다시 센다 (점수·글은 캐시 그대로)
  const birth = birthProfileOf(profile);
  const cachedRaw = cachedFortuneContent(cachedRow ?? null, profile.pillars, birth);
  const cachedFortune = cachedRaw ? withLivePersonal(cachedRaw, entries, today) : null;
  let fortuneCard;
  if (cachedFortune) {
    fortuneCard = <FortuneCard fortune={cachedFortune} dateLabel={fortuneDateLabel} ganjiKo={ganji.ko} canVote vote={vote} defaultOpen={defaultOpen} version={FORTUNE_VERSION} variant="seal" theme="blend" recall={recallOf(entries, today, cachedFortune.core ? [cachedFortune.core.dayLuck.stem.family, cachedFortune.core.dayLuck.branch.family] : [], profile.pillars.day.stem)} />;
  } else {
    startFortune({ date: today, pillars: profile.pillars, profile: birth, entries, owner: { userId: user.id }, cached: cachedRow });
    // 지문을 넘겨 "지금 원국·입력으로 만든 행"이 생겼을 때만 준비됐다고 본다 (옛 지문 행은 아직 아님)
    fortuneCard = <FortunePending character={myCharacter.characterSrc} date={today} fingerprint={fingerprint(profile.pillars, birth)} />;
  }

  // 새벽 4시 전이고 어제 기록이 없으면 "어젯밤" — 쓰기 화면도 같은 규칙으로 어제를 연다 (writeNav.nightCarryDate)
  const carry = nightCarryDate(today, hour, entries.some((e) => e.entry_date === addDays(today, -1)));
  // 명세 55 (2026-11-21): 어제가 비었거나 오래 비웠으면 한 줄 — 값만 계산해 둔다, 화면은 디자인 쪽이 붙인다 (lib/gap.ts)
  const gap = gapNotice(entries.map((e) => e.entry_date), today, Boolean(carry));
  // 명세 59 3번 → 66: 낮에 아직 안 쓴 날은 "오늘 기록하기" 금색 버튼이 펼친 운세 카드 밑(화면 두 장 아래)에 있다 —
  // 머리 아래에 작은 글자 링크 하나로 쓰기까지 가는 길을 낸다(금색 면 아님). 기록이 있는 날 · 밤 · 새벽(카드가 접혀 기록 카드가 이미 위에 있다)에는 두지 않는다
  const quickWrite = !entry && !carry && defaultOpen && Boolean(cachedFortune);
  // 명세 68 (2026-12-16 주인 "추천대로"): 올해 흐름은 나 탭에서 여기로 — 운세끼리 한 화면에. 오늘 운세 카드 바로 아래. 토스 today.ts와 같은 함수 · 같은 인자
  const yearFlow = yearFlowOf(profile.pillars, today);
  // 오늘의 기록 카드 아래 두 줄 (2026-10-09 Q4 = C): 카드 획득 + 지표
  const sameGanjiTimes = entries.filter((e) => e.day_ganji_index === ganji.index).length;
  const metCards = new Set(entries.map((e) => e.day_ganji_index)).size;
  const streak = streakOf(entries, today);
  // 명세 75: 오늘의 질문 + 60일 전 같은 날의 한 줄 — 아직 안 쓴 날 쓰기 카드 안에만(새벽에 어제를 쓰는 때는 없다).
  // 그날 한 줄은 화면에만 — 운세 글감(entries)에는 넣지 않는다. 읽기에 실패하면 지난 줄 없이 그린다
  const question = dayQuestionOf(ganji.ko, ganji.index);
  const backDate = entry || carry ? null : lookBackDateOf(entries, today, ganji.index);
  const backEntry = backDate ? await getEntry(supabase, user.id, backDate).catch(() => null) : null;
  const lookBack = lookBackOf(backDate, backEntry?.note || backEntry?.diary?.split("\n")[0], today, ganji.ko);
  // 명세 73: 오늘 아직 안 썼으면 오늘 쓰면 무엇이 되는지 — 머리의 '오늘' 얼굴 아래 띠지 하나. 새벽에 어제를 쓰는 때는 없다(토스 today.ts와 같은 규칙)
  const cue = carry ? null : todayCueOf({ today, todayIndex: ganji.index, entries });
  const writeCard = entry ? (
    <TodayEntryCard
      entry={entry}
      today={today}
      ganjiKo={ganji.ko}
      sameGanjiTimes={sameGanjiTimes}
      metCards={metCards}
      streak={streak.current}
      rests={streak.rests}
      // 명세 70: 칩은 절기 다섯 칸(토스 today.ts와 같은 함수)
      // 명세 72: 60칸을 다 모은 뒤의 바퀴(토스 today.ts와 같은 함수)
      round={albumRoundOfIndexes(entries.map((e) => e.day_ganji_index))}
      justSaved={false}
      // 명세 55: 오늘은 썼는데 어제가 비었으면 카드 맨 아래 한 줄(나무라지 않는다 — 지금 채울 수 있다는 것만)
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
      {/* 명세 55: 오래 비웠다 돌아온 날 — 한 줄 인사. 빈 날을 채우라는 말 · 링크 · 날 수는 없다 */}
      {gap?.kind === "long" && <p className="missed-line missed-line--back">오랜만이에요. 오늘부터 다시 쌓아요</p>}
      <h2 className="font-serif text-[24px] leading-snug">{carry ? "어젯밤 하루, 어땠어요?" : "오늘 하루, 어땠어요?"}</h2>
      <p className="mt-2 text-[15px] text-muted">
        {carry ? "자정이 지났지만 아직 어젯밤이에요. 어제 날짜로 남겨요." : "행복도 하나만 골라도 돼요. 30초면 끝나요."}
      </p>
      {!carry && <DayQuestion question={question} lookBack={lookBack} />}
      {/* 금색 면 버튼은 화면에 하나 — 이것 */}
      <Link href="/write" className={goldButton}>
        {carry ? "어젯밤 기록하기" : "오늘 기록하기"}
      </Link>
      {/* 명세 55: 어제가 비었으면 금색 버튼 아래 작은 글씨 한 줄 + 글자 링크(어제 하루만). 금색 면은 여전히 위의 버튼 하나 */}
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
    <main className="relative flex flex-col gap-5" data-corner="gear">
      {/* 명세 57 · 58 → 66: 오른쪽 위 톱니(설정) — 오늘 · 쓰기 · 나 같은 자리 */}
      <SettingsGear />
      {/* 이 기기에서 쓰던 계정을 적어 둔다 — 세션을 잃으면 AnonBoot가 새 계정 대신 /restore로 (ANON_START.md 8절) */}
      <RememberAccount userId={user.id} anonymous={user.is_anonymous} />
      {/* 머리 (v3.9): 가운데 축. 제목(날짜·간지) → 한 줄 → 두 캐릭터 "나 × 오늘"을 가운데에 크게(각 108px).
          그림은 이 한 쌍이 전부. v3.27: 얼굴 그림(faces)을 달창(moon-window) 창틀 안에 — 내 쪽 금빛 창틀, 오늘 쪽 녹갈 창틀. 색으로 길흉을 말하지 않는다 */}
      <header className="flex flex-col items-center text-center">
        {/* v3.10: 날짜는 위 한 줄(작게). 간지는 캐릭터 라벨이 말한다. 순번·기록 일수 줄은 뺐다(기록 일수는 나 화면 머리로) */}
        <h1 className="today-date">{formatKoreanDate(today)}</h1>
        <div className="medal-pair" aria-label={`나 ${myCharacter.ganjiKo} × 오늘 ${ganji.ko}`}>
          <span className="medal-pair__item">
            <span className="medal medal--me" title={`내 일주 캐릭터 ${myCharacter.ganjiKo}(${myCharacter.animal})`}>
              <img src={myCharacter.faceSrc} alt={`내 캐릭터 ${myCharacter.ganjiKo} ${myCharacter.animal}`} width={100} height={100} data-ganji={myCharacter.ganjiKo} />
              <span className="medal__frame" aria-hidden />
            </span>
            <span className="medal-pair__label">
              <span className="medal-pair__who">나</span>
              <HanjaByElement hanja={myHanja} label={myCharacter.ganjiKo} />
            </span>
          </span>
          <span aria-hidden className="medal-pair__x">
            ×
          </span>
          <span className="medal-pair__item">
            <span className="medal medal--today" title={`오늘 일진 캐릭터 ${ganji.ko}(${todayCharacter.animal})`}>
              <img src={todayCharacter.faceSrc} alt={`오늘 ${ganji.ko}일 캐릭터 ${todayCharacter.animal}`} width={100} height={100} data-ganji={ganji.ko} />
              <span className="medal__frame" aria-hidden />
            </span>
            <span className="medal-pair__label">
              <span className="medal-pair__who">오늘</span>
              <HanjaByElement hanja={ganji.hanja} label={ganji.ko} />
            </span>
            {/* 명세 73: 오늘 칸 예고 — 쓰기 전에만. 모양은 디자이너(.today-cue) */}
            {cue && (
              <span className="today-cue" data-kind={cue.kind}>
                {cue.text}
              </span>
            )}
          </span>
        </div>
        {quickWrite && (
          <Link href="/write" className="today-quick">
            오늘 기록하기 <span aria-hidden>›</span>
          </Link>
        )}
      </header>

      {/* 어젯밤의 내가 남긴 쪽지 (2026-10-31): 오늘 처음 열 때 펼쳐지고, 그 뒤엔 접힌 띠 */}
      {yesterdayEntry?.tomorrow_note && <TomorrowNote date={today} text={yesterdayEntry.tomorrow_note} />}
      {/* 순서 고정: 운세 카드가 늘 위, 기록 카드가 아래 (톤 v3) */}
      {fortuneCard}
      {/* 명세 68: 올해 흐름 — 운세 카드 아래. 모양(접힌 띠 → 펼침)은 디자이너 */}
      <YearFlowCard flow={yearFlow} />
      {writeCard}
      {/* 첫 저장 직후(그리고 7건째) 한 번: Google 연결 안내 (docs/ANON_START.md 2절) */}
      {showLinkPrompt && <LinkPromptCard nextCount={linkState.promptCount + 1} />}
    </main>
  );
}
