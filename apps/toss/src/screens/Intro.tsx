// 첫 소개 — 넘기는 세 장 (명세 56). 생년월일을 받기 전에 이 앱이 하는 일을 진짜 화면 조각으로 보여 준다.
// AI 고지(앱인토스: 생성형 AI는 처음 쓸 때 알린다)가 이 안에 있다 — 3장의 시작 버튼을 누르는 것이 확인이다.
// 장 이동은 주소를 바꾸지 않는다(히스토리를 쌓지 않는다 — 토스 바의 뒤로 = 미니앱 종료).
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { BRANCHES, BRANCHES_KO, STEMS, STEMS_KO, STEM_META, BRANCH_META, type StemHanja } from "@saju/engine";
import { FortuneCard } from "@/components/FortuneCard";
import { characterOfGanji } from "@/lib/character";
import { happinessTier, moodTone } from "@/lib/entry";
import type { FortuneContent } from "@/lib/fortune/types";
import { knownHasProfile } from "../api/client";
import fixture from "../fixtures/fortune.json";
import { navigate } from "../router";
import { markNoticeDone } from "../toss/session";

const goldButton = "gold-plate flex h-14 w-full items-center justify-center rounded-xl text-[17px] font-bold text-gold-ink";

/* ── 예시 자료 (고정) ─────────────────────────────── */
const ME = "을사";
const DAY = fixture.ganjiKo;
const hanjaOf = (ko: string): string => {
  const s = (STEMS_KO as readonly string[]).indexOf(ko.slice(0, 1));
  const b = (BRANCHES_KO as readonly string[]).indexOf(ko.slice(1, 2));
  return s >= 0 && b >= 0 ? `${STEMS[s]}${BRANCHES[b]}` : "";
};
// 첫인상은 밝은 날로 (2026-12-03 주인 요청). 닫힌 카드에 보이는 머리글·인장만 바꾼다 — 인장 낱말은 seals.ts의 식신 good 그대로
const SAMPLE_FORTUNE: FortuneContent = {
  ...(fixture.fortune as unknown as FortuneContent),
  date: fixture.date,
  dayGanjiKo: DAY,
  dayGanjiHanja: hanjaOf(DAY),
  score: 7.8,
  band: "좋음",
  headline: "말이 부드럽게 나오고 마음에 여유가 있는 날이에요",
  seals: [
    { word: "여유", tone: "good" },
    { word: "부드러운 말", tone: "good" },
  ],
};
/** 달력 네 줄 — null은 기록 없는 날 */
const CAL: (number | null)[] = [7, 5, 10, null, 6, 4, 10, 7, 5, null, 9, 7, 4, 10, 8, null, 4, 9, 7, 5, 2, null, 6, 4, 10, 8, 6, null];
/** 60갑자 앞 서른 칸 — 비운 칸(아직 못 만난 간지) */
const GRID_EMPTY = new Set([0, 6, 12, 18, 24]);
const GANJI20 = Array.from({ length: 30 }, (_, i) => ({ ko: `${STEMS_KO[i % 10]}${BRANCHES_KO[i % 12]}`, stem: STEMS[i % 10], branch: BRANCHES[i % 12] }));
const MOODS: { name: string; label: string; on?: boolean }[] = [{ name: "기쁨", label: "기쁨·신남", on: true }, { name: "설렘", label: "설렘" }, { name: "뿌듯함", label: "뿌듯함" }];

const EL_TEXT: Record<string, string> = { wood: "text-el-wood", fire: "text-el-fire", earth: "text-el-earth", metal: "text-el-metal", water: "text-el-water" };
function Hanja({ ko }: { ko: string }) {
  const [s, b] = [...hanjaOf(ko)];
  const se = STEM_META[s as StemHanja]?.element;
  const be = BRANCH_META[b as keyof typeof BRANCH_META]?.element;
  return (
    <span className="medal-pair__hanja" lang="zh-Hant">
      <span className={se ? EL_TEXT[se] : undefined}>{s}</span>
      <span className={be ? EL_TEXT[be] : undefined}>{b}</span>
    </span>
  );
}
function Medal({ ko, who, kind }: { ko: string; who: string; kind: "me" | "today" }) {
  return (
    <span className="medal-pair__item">
      <span className={`medal medal--${kind}`}>
        <img src={characterOfGanji(ko).faceSrc} alt="" width={100} height={100} data-ganji={ko} />
        <span className="medal__frame" />
      </span>
      <span className="medal-pair__label">
        <span className="medal-pair__who">{who}</span>
        <Hanja ko={ko} />
      </span>
    </span>
  );
}

/* ── 장마다의 화면 조각: 기존 조각·클래스 그대로, 작게. 누를 수 없다(inert) ── */
function PieceMorning() {
  return (
    <>
      <div className="medal-pair">
        <Medal ko={ME} who="나" kind="me" />
        <span className="medal-pair__x">×</span>
        <Medal ko={DAY} who="오늘" kind="today" />
      </div>
      <div className="mt-5">
        <FortuneCard fortune={SAMPLE_FORTUNE} ganjiKo={DAY} canVote={false} vote={null} defaultOpen={false} variant="seal" theme="blend" />
      </div>
    </>
  );
}
function PieceNight() {
  return (
    <div className="card-frame card-paper flex flex-col gap-6 p-5">
      <div className="entry-happy">
        <p className="text-[17px] font-bold">행복도</p>
        <p className="entry-areas__total mt-1 text-sm text-muted">
          <span className="entry-areas__sum">
            <span className="entry-areas__score">8</span>
            <span className="entry-areas__hint">점, 괜찮았어요</span>
          </span>
        </p>
        <span className="happy-bar mt-2" style={{ "--h": 0.8 } as CSSProperties}>
          <span className="happy-bar__fill" />
        </span>
        <div className="entry-happy__stamps mt-3 grid grid-cols-5 gap-2">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <label key={n} className="relative">
              <input type="radio" checked={n === 8} readOnly tabIndex={-1} className="peer sr-only" />
              <span data-level={n} className={`stamp entry-happy__stamp flex aspect-square items-center justify-center font-serif ${n === 8 ? "stamp--on" : ""}`}>
                {n}
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="mood-group" data-group="up">
        <p className="mood-group__head">들뜸</p>
        <div className="mood-grid">
          {MOODS.map((m) => (
            <label key={m.name} className="pick-slot">
              <input type="checkbox" checked={Boolean(m.on)} readOnly tabIndex={-1} className="peer sr-only" />
              <span data-tone={moodTone(m.name)} className="pick pick--mood">
                <span>{m.label}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
function PieceStack() {
  return (
    <>
      <ol className="cal__grid grid grid-cols-7 gap-1">
        {CAL.map((h, i) => (
          <li key={i} className="cal__cell" data-has={h !== null ? "" : undefined} data-tier={h !== null ? happinessTier(h) : undefined} style={h !== null ? ({ "--h": (h - 1) / 9 } as CSSProperties) : undefined}>
            <span className="cal__day">{i + 1}</span>
            {h !== null && <span className="cal__stamp">{h}</span>}
          </li>
        ))}
      </ol>
      <ol className="mt-4 grid grid-cols-10 gap-px">
        {GANJI20.map((g, i) => {
          const has = !GRID_EMPTY.has(i);
          return (
            <li key={g.ko}>
              <span data-el={STEM_META[g.stem as StemHanja]?.element} className={`flex aspect-square w-full items-center justify-center rounded-[18%] ${has ? "album-cell" : "board-cell"}`} style={{ "--ink": 0.5 + ((i * 7) % 5) / 10 } as CSSProperties}>
                {has ? <img src={characterOfGanji(g.ko).faceSrc} alt="" width={64} height={64} decoding="async" className="album-cell__img" /> : <span className="font-serif text-[12px] leading-none text-muted">{g.branch}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

interface Page {
  title: string;
  body: string;
  piece: ReactNode;
}
const PAGES: Page[] = [
  { title: "아침마다 오늘의 운세가 와요", body: "내 사주와 그날의 일진을 계산하고, 그 결과를 AI가 글로 풀어 써요. 한 줄 결론, 조심할 점, 해 볼 것까지 있어요.", piece: <PieceMorning /> },
  { title: "밤에는 30초만 적어요", body: "행복도 도장 하나만 찍어도 돼요. 기분과 있었던 일은 고르기만 하면 돼요. 일기 글은 다른 사람에게 보이지 않아요.", piece: <PieceNight /> },
  { title: "쌓이면 내가 보여요", body: "달력에 도장이 찍히고 60갑자 카드가 한 장씩 모여요. 내가 어떤 날에 행복했는지도 볼 수 있어요.", piece: <PieceStack /> },
];
const LAST = PAGES.length - 1;
/** 3장 시작 버튼 바로 위 — 이 줄을 보고 버튼을 누르는 것이 AI 고지의 확인이다 */
const NOTICE = "오늘의 운세는 사주 계산을 바탕으로 AI가 쓴 글이에요. 생년월일은 사주를 계산하는 데만 써요.";

export function Intro() {
  // 생년월일은 이미 있는데 이 기기에 고지 표시가 없는 사람(다른 기기 · 저장소 지워짐)은 3장부터
  const hasProfile = knownHasProfile();
  const [page, setPage] = useState(hasProfile ? LAST : 0);
  const from = useRef<{ x: number; y: number } | null>(null);
  const go = (n: number) => setPage(Math.max(0, Math.min(LAST, n)));

  const start = () => {
    markNoticeDone();
    navigate(hasProfile ? "/" : "/onboarding?next=/", "replace");
  };
  const down = (e: PointerEvent) => {
    from.current = { x: e.clientX, y: e.clientY };
  };
  const up = (e: PointerEvent) => {
    const a = from.current;
    from.current = null;
    if (!a) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) go(page + (dx < 0 ? 1 : -1));
  };

  return (
    <main className="intro">
      <div className="intro__top">
        {page < LAST && (
          <button type="button" className="intro__skip tap" onClick={() => go(LAST)}>
            건너뛰기
          </button>
        )}
      </div>
      <div className="intro__view" onPointerDown={down} onPointerUp={up} onPointerCancel={() => (from.current = null)}>
        <div className="intro__track" style={{ transform: `translateX(${-page * 100}%)` }}>
          {PAGES.map((p, i) => (
            <section key={p.title} className="intro__page" inert={i !== page} aria-hidden={i !== page} aria-roledescription="장" aria-label={`${PAGES.length}장 가운데 ${i + 1}장`}>
              <div className="intro__stage" aria-hidden inert>
                <div className="intro__piece">{p.piece}</div>
              </div>
              <h1 className="intro__title font-serif">{p.title}</h1>
              <p className="intro__body">{p.body}</p>
              {i === LAST && <p className="intro__notice">{NOTICE}</p>}
            </section>
          ))}
        </div>
      </div>
      <div className="intro__foot">
        <div className="intro__dots" aria-hidden>
          {PAGES.map((p, i) => (
            <i key={p.title} data-on={i === page ? "" : undefined} />
          ))}
        </div>
        {page < LAST ? (
          <button type="button" className={goldButton} onClick={() => go(page + 1)}>
            다음
          </button>
        ) : (
          <button type="button" className={goldButton} onClick={start}>
            {hasProfile ? "오늘 운세 보기" : "내 카드 뽑기"}
          </button>
        )}
      </div>
    </main>
  );
}
