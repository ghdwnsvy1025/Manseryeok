"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { RowProgress } from "@/lib/stats/ganji";
import type { TermProgress } from "@/lib/stats/jeolgi";
import type { DayEvent } from "@/lib/stats/events";
import { roundWord } from "@/lib/stats/round-word";
import { dayRangeWord } from "@/lib/time";

interface Props {
  /**
   * save 모드(v3.5): 오늘 일진 한글 ("갑인"). 틀 안 간지 글자와 "{ganjiKo}일 카드에 오늘 도장을 찍었어요"에 쓴다.
   * reveal 모드: 내 일주 한글 ("기축").
   */
  ganjiKo: string;
  /** 오늘 일진 한자 ("甲寅", save 모드). 틀 안 간지 글자 옆에 ink색으로 */
  ganjiHanja?: string;
  /** reveal: 내 일주 정사각 카드. save(v3.10): 오늘 일진 정사각 카드 — 있으면 틀+캐릭터 대신 이 카드에 점수 도장 */
  cardSrc?: string;
  /** save 모드(v3.5) — 오늘 일진의 캐릭터 그림 (characterOfGanji(today).characterSrc = /characters/{간지}.webp). char-frame 틀 안에 들어간다 */
  characterSrc?: string;
  /** 오늘 행복도. reveal 모드에서는 쓰지 않는다 */
  happiness?: number;
  /** 같은 저장을 두 번 터뜨리지 않기 위한 열쇠 (날짜·내용). 바뀌면 다시 터진다. reveal 모드에서는 쓰지 않는다 */
  signature?: string;
  /** 오늘의 작은 약속을 지킨 날 (톤 v3.2) → 카드가 금테. 시각은 디자이너가 data-kept로 입힌다 */
  kept?: boolean;
  /** 지난 도장들: 최근 7개 기록의 행복도 (오늘 제외, 최신순). 명세 69부터 그리지 않는다 — 그 자리는 줄 진척(row). 부르는 쪽 호환으로 받기만 한다 */
  recentHappiness?: number[];
  /**
   * "save"(기본) = 저장 완료 팡: 오버레이 + 도장 + 글자 + "확인" 버튼으로 걷힘 (v3.6, 자동 닫힘 없음).
   * "reveal" = /welcome 카드 등장: 오버레이·도장·자동 닫힘 없이 제자리에서. v3.8: characterSrc가 있으면
   *   실루엣(검은 컷아웃, 1.2초 정지) → 팡 → 같은 자리·같은 크기의 정사각 카드. 글·버튼은 부모가 둔다(형제 .burst-text — 실루엣 동안 CSS가 숨긴다).
   */
  mode?: "save" | "reveal";
  /** save 모드: 저장한 날을 부르는 말 ("오늘", "어제", "10월 13일"). 기본 "오늘" */
  when?: string;
  /** 명세 65: 기록 7일까지 남은 날(7 − 기록 수). 1 이상이면 "N일 더 쓰면…", 0이면 "이제…", 음수 · 없음이면 줄째 없음 */
  unlockLeft?: number;
  /**
   * 명세 68 (2026-12-16): 저장을 누르는 순간 뜬 팡이 서버 답(그날 운세 · 남은 날 · 지난 도장)을 기다리는 중.
   * 오버레이에 data-waiting — 늦은 줄이 들어올 자리를 디자이너가 잡아 "확인"이 밀리지 않게. 열린 뒤에 생긴 줄 · 점에는 data-late
   */
  waiting?: boolean;
  /**
   * 명세 69 (2026-12-16 주인 "줄 채우기 먼저"): 저장한 날이 든 도장판 줄(이어진 열흘)의 진척 — 늦은 줄(서버 답 뒤).
   * filled[10] · col(저장한 칸) · justFilled · rowsDone. 없으면(옛 서버 · 답 전) 줄 진척을 그리지 않는다. 시각은 디자이너
   */
  row?: RowProgress | null;
  /** 명세 69: 이 저장으로 줄이 다 찼고 이 기기에서 처음 — "한 줄을 다 채웠어요" + 금빛 가루. 같은 날을 고쳐 다시 저장하면 false */
  celebrateRow?: boolean;
  /** 명세 70: 저장한 날이 든 절기의 진척(늦은 줄). 팡은 celebrateTerm일 때만 그린다 — 나머지 날의 진척은 오늘 기록 카드 칩 · 나 탭 절기 도장판 */
  term?: TermProgress | null;
  /** 명세 70: 이 저장으로 그 절기의 다섯째 날이 찼고 이 기기에서 처음 — "○○ 도장을 받았어요" + 절기 이름 인장 */
  celebrateTerm?: boolean;
  /** 명세 71: 저장한 날이 행사 날(입춘 · 설날)이면 그 행사(늦은 줄). 팡은 celebrateEvent일 때만 그린다 */
  event?: DayEvent | null;
  /** 명세 71: 그 행사 날을 이 기기에서 처음 축하한다 */
  celebrateEvent?: boolean;
  /**
   * save 모드: 닫힘(확인 → 0.2초)이 끝나면 부른다. 주면 주소 꼬리 떼기 · 달력으로 내려가기를 하지 않는다 — 부른 쪽(BurstHost → 나 화면 BurstLanding)이 한다.
   * 안 주면 전처럼 이 조각이 직접 한다
   */
  onClose?: () => void;
}

/** 키트 sprite sheet(1024×1024) 안의 조각 위치 [x, y, w, h] — ui-kit/pop-pieces.json에서 측정 */
const PAPER_BITS: [number, number, number, number][] = [
  [80, 68, 312, 232],
  [652, 68, 308, 268],
  [416, 268, 224, 280],
  [80, 416, 260, 224],
  [724, 420, 236, 252],
  [440, 624, 212, 332],
  [76, 728, 320, 204],
  [748, 748, 212, 216],
];
const GOLD_BITS: [number, number, number, number][] = [
  [164, 104, 192, 188],
  [764, 192, 208, 144],
  [436, 340, 212, 224],
  [788, 492, 152, 120],
  [72, 592, 248, 128],
  [648, 728, 152, 148],
  [252, 820, 160, 112],
  [564, 108, 84, 84],
];
const SHEET = 1024;

/** 조각 하나 — 1024 시트의 [x,y,w,h] 영역을 size px 폭으로 잘라 보이고, (dx,dy)로 날아간다 */
function Bit({ kind, box, size, dx, dy, rot }: { kind: "paper" | "gold"; box: [number, number, number, number]; size: number; dx: number; dy: number; rot: number }) {
  const [x, y, w, h] = box;
  const style: CSSProperties & Record<"--dx" | "--dy" | "--rot", string> = {
    width: size,
    height: (size * h) / w,
    backgroundSize: `${(SHEET / w) * 100}% ${(SHEET / h) * 100}%`,
    backgroundPosition: `${(x / (SHEET - w)) * 100}% ${(y / (SHEET - h)) * 100}%`,
    "--dx": `${dx}px`,
    "--dy": `${dy}px`,
    "--rot": `${rot}deg`,
  };
  return <span aria-hidden className={`burst-bit burst-bit--${kind}`} style={style} />;
}

/**
 * 저장 완료 보상 "팡" (톤 v3.1 — 색종이 금지의 유일한 예외).
 * 한지 반투명 오버레이 → 오늘 일진 캐릭터를 char-frame 틀에 넣은 카드(v3.5)가 팡 → 뒤에서 한지 조각 8·금빛 가루 8이 1회 흩어진다.
 * v3.6: 자동으로 닫히지 않고 "확인" 금색 버튼으로만 닫힌다(바깥 탭 무시). 설명 한 줄(행복도·간지·약속 지킴). reduced-motion이면 팡·흩날림 없이 카드만.
 * 오늘 화면(/?saved=날짜)에서 한 번만 뜬다. 저장 자체는 서버 액션이 끝낸 뒤라 성공이 보장된다.
 */
export function SaveBurst({ ganjiKo, ganjiHanja, cardSrc, characterSrc, happiness, signature = "", kept = false, mode = "save", when = "오늘", unlockLeft, waiting = false, row = null, celebrateRow = false, term = null, celebrateTerm = false, event = null, celebrateEvent = false, onClose }: Props) {
  const [phase, setPhase] = useState<"hidden" | "open" | "closing">("hidden");
  // 명세 68: 처음 그릴 때 있던 줄. 그 뒤에 생긴 줄은 data-late(디자이너가 짧게 나타나게). 명세 69: 지난 도장 점 자리는 줄 진척(row)이 맡는다
  // 2026-12-17 주인: 팡의 "오늘 운세" 한 줄(명세 65)은 오늘 탭 운세 카드와 겹쳐 뺐다 — 그 자리에 절기 도장(명세 70, 받은 날만)
  const [atOpen] = useState(() => ({ unlock: unlockLeft !== undefined && unlockLeft >= 0, row: Boolean(row), term: Boolean(term && celebrateTerm), event: Boolean(event && celebrateEvent) }));
  const late = (had: boolean) => (had ? undefined : "");
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const reveal = mode === "reveal";
  // reveal(v3.8): 실루엣 → 열림. 실루엣 1.2초(reduced-motion 0.6초) 동안 cardSrc를 미리 받고, 받아진 뒤에 팡(최대 3초, 그 뒤엔 그냥 교체).
  // 컷아웃이 없으면 실루엣 없이 바로 카드
  const [revealPhase, setRevealPhase] = useState<"silhouette" | "open">(reveal && characterSrc ? "silhouette" : "open");
  // 이 인스턴스가 이미 한 번 열었는지. 개발 모드 StrictMode가 effect를 두 번 돌릴 때
  // 두 번째 실행이 sessionStorage 열쇠를 보고 빠져나가 닫힘 타이머가 사라지는 것을 막는다
  const opened = useRef(false);

  useEffect(() => {
    if (!reveal || !characterSrc || !cardSrc) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = reduced ? 600 : 1200;
    let held = false;
    let loaded = false;
    let done = false;
    const open = () => {
      if (done) return;
      done = true;
      setRevealPhase("open");
    };
    const img = new Image();
    img.onload = img.onerror = () => {
      loaded = true;
      if (held) open();
    };
    img.src = cardSrc;
    const t1 = window.setTimeout(() => {
      held = true;
      if (loaded) open();
    }, hold);
    const t2 = window.setTimeout(open, 3000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [reveal, characterSrc, cardSrc]);

  useEffect(() => {
    if (reveal) {
      setPhase("open");
      return;
    }
    const key = `saju-burst:${signature}`;
    try {
      if (sessionStorage.getItem(key) && !opened.current) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* 저장소를 못 써도 한 번은 보여 준다 */
    }
    opened.current = true;
    setPhase("open");
    try {
      navigator.vibrate?.(30);
    } catch {
      /* 진동 미지원 */
    }
    // v3.6: 자동으로 닫히지 않는다 — "확인" 버튼으로만. reduced-motion도 같다
  }, [signature, reveal]);

  useEffect(() => {
    if (phase !== "closing") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // 닫히면 주소에서 saved·at 꼬리만 뗀다 (톤 v3.6 "닫히면 /"). 2026-10-24: 팡은 나 탭(/me?d=날짜&saved=…)에서 뜨므로 달력 선택(d·m)은 남긴다
    const t = window.setTimeout(() => {
      setPhase("hidden");
      if (!reveal && onCloseRef.current) {
        onCloseRef.current();
        return;
      }
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete("saved");
        url.searchParams.delete("at");
        window.history.replaceState(null, "", url.pathname + url.search);
      } catch {
        /* 주소를 못 고쳐도 화면은 닫힌다 */
      }
      if (!reveal) {
        // 2026-10-24: 나 탭이면 달력·그래프 묶음(#me-records)을 위로. (오늘 화면에서 뜨던 때는 운세 투표 #fortune-vote로 — v3.15 Q6 = A)
        const records = document.getElementById("me-records");
        const target = records ?? document.getElementById("fortune-vote");
        target?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: records ? "start" : "center" });
      }
    }, reduced ? 0 : 200);
    return () => window.clearTimeout(t);
  }, [phase, reveal]);

  // save 모드만 숨김 상태가 있다. reveal은 처음부터 실루엣을 그린다(첫 그림이 비면 안 된다)
  if (!reveal && phase === "hidden") return null;

  // 16조각이 둥글게 퍼진다. 방향·거리·회전은 고정값 — 매번 같아야 "장치"가 아니라 "물건"으로 읽힌다
  const bits = [...PAPER_BITS.map((b) => ({ kind: "paper" as const, box: b })), ...GOLD_BITS.map((b) => ({ kind: "gold" as const, box: b }))].map(
    (bit, i) => {
      const angle = (i / 16) * Math.PI * 2 + (i % 2 ? 0.25 : -0.15);
      // 카드 반폭 ~116px·반높이 ~160px(375px 화면) 바깥까지 날아가야 보인다
      const dist = 200 + (i % 3) * 40 + (bit.kind === "gold" ? 30 : 0);
      return { ...bit, dx: Math.round(Math.cos(angle) * dist), dy: Math.round(Math.sin(angle) * dist), rot: (i % 2 ? 1 : -1) * (40 + (i % 4) * 25), size: bit.kind === "paper" ? 44 + (i % 3) * 8 : 18 + (i % 3) * 6 };
    },
  );

  // 명세 69: 줄 진척. 찬 칸 수 · 다 찼는지 · 다 찬 첫 순간의 금빛 가루(방향 · 거리 고정 — 위 조각들과 같은 까닭)
  const rowCount = row ? row.filled.filter(Boolean).length : 0;
  const rowFull = row !== null && row.filled.length > 0 && row.filled.every(Boolean);
  // 2026-12-16 주인 "한줄은 어떻게 채우는 거야??": 한 줄이 어느 열흘인지 날짜로 — "12월 16일 ~ 25일 열흘 · 8 / 10"
  const rowRange = row?.from && row.to ? dayRangeWord(row.from, row.to) : null;
  // 명세 72: 두 바퀴째부터 줄 · 판 축하 글에 바퀴를 붙인다("두 바퀴째 한 줄을 다 채웠어요")
  const roundTag = row && (row.round ?? 1) >= 2 ? `${roundWord(row.round ?? 1)} ` : "";
  const boardLine = roundTag ? `${roundTag}판을 다 채웠어요` : "60칸 판을 다 채웠어요";
  const rowDust = GOLD_BITS.map((box, i) => {
    const angle = (i / GOLD_BITS.length) * Math.PI * 2 + (i % 2 ? 0.3 : -0.2);
    const dist = 78 + (i % 3) * 22;
    // 줄은 가로로 길다 — 가로로 더 멀리, 세로는 덜
    return { kind: "gold" as const, box, dx: Math.round(Math.cos(angle) * dist * 1.5), dy: Math.round(Math.sin(angle) * dist * 0.75), rot: (i % 2 ? 1 : -1) * (50 + (i % 4) * 20), size: 14 + (i % 3) * 5 };
  });

  // reveal (/welcome, v3.8): 정사각 무대 하나. 실루엣(card-frame 틀 + paper-2 + 검은 컷아웃, 정지) → 1.2초 뒤 팡 → 정사각 카드가 같은 자리·같은 크기로.
  // 글·버튼은 부모의 형제 .burst-text — data-phase가 "silhouette"인 동안 CSS가 숨긴다. 캡션 한 줄은 여기서
  if (reveal) {
    const opened = revealPhase === "open";
    return (
      <>
        <div className="reveal-stage" data-phase={revealPhase}>
          {opened && bits.map((b, i) => <Bit key={i} {...b} />)}
          {characterSrc && (
            <div className="reveal-silhouette card-frame" aria-hidden={opened ? true : undefined}>
              <img src={characterSrc} alt="" width={675} height={900} />
            </div>
          )}
          {opened && <img src={cardSrc} alt={`${ganjiKo} 카드`} width={1080} height={1080} className="burst-card relative h-auto w-full" />}
        </div>
        {characterSrc && (
          <p className="reveal-caption" aria-live="polite">
            당신의 카드를 찾고 있어요
          </p>
        )}
      </>
    );
  }

  const cardBlock = (
    <div className="relative flex w-[62vw] max-w-[320px] flex-col items-center">
      {bits.map((b, i) => (
        <Bit key={i} {...b} />
      ))}
      {!reveal && cardSrc ? (
        // save (v3.10): 오늘 일진의 정사각 카드 그대로 + 오른쪽 아래 모서리에 행복도 인주 도장. 틀·간지 글자 없음(카드가 가짐). 모양은 디자이너(.today-card)
        <div data-kept={kept ? "" : undefined} className="burst-card today-card relative w-full">
          <img src={cardSrc} alt={`${ganjiKo} 카드`} width={1080} height={1080} className="h-auto w-full" />
          {happiness !== undefined && (
            <span className="burst-stamp" aria-label={`행복도 ${happiness}`}>
              {happiness}
            </span>
          )}
        </div>
      ) : !characterSrc ? (
        <img src={cardSrc} alt={`${ganjiKo} 카드`} width={1080} height={1080} data-kept={kept ? "" : undefined} className="burst-card relative h-auto w-full" />
      ) : (
        // save (v3.5): char-frame 틀(3:4) 안에 위 간지 글자 · 가운데 오늘 일진 캐릭터 · 아래 행복도 인주 도장. 설명·별점 없음
        <div data-kept={kept ? "" : undefined} className="burst-card char-card relative w-full">
          <p className="char-card__ganji font-serif text-[22px] leading-none">
            <span className="text-ganji">{ganjiKo}</span>
            {ganjiHanja && <span className="ml-2 text-ink">{ganjiHanja}</span>}
          </p>
          <img src={characterSrc} alt={`${ganjiKo} 캐릭터`} width={777} height={900} className="char-card__figure" />
          {/* 행복도 인주 도장 — 카드 팡 150ms 뒤 꽝 (v3.2). 숫자 한지색 */}
          {happiness !== undefined && (
            <span className="burst-stamp" aria-label={`행복도 ${happiness}`}>
              {happiness}
            </span>
          )}
        </div>
      )}
      {/* 명세 69: 이 줄 열 칸 — 지난 도장 점 7개(v3.3, recentHappiness)가 있던 자리. 도장판의 한 줄(이어진 열흘)을 작게 옮긴 것.
          빈 칸 = 빈 도장 자리, 모은 칸 = 먹 도장, 방금 찍은 칸 = 인주 도장. 다 찬 줄은 도장판과 같은 금빛 선 + 끝 인장(CSS) */}
      {!reveal && row && (
        <div
          className="burst-row"
          role="img"
          aria-label={
            rowFull && celebrateRow && row.boardDone
              ? boardLine
              : rowFull && celebrateRow
              ? `${rowRange ? `${rowRange} ` : ""}${roundTag}열흘 한 줄을 다 채웠어요`
              : rowRange
                ? `${rowRange} 열흘 중 ${rowCount}칸을 모았어요`
                : `이 줄 열 칸 중 ${rowCount}칸`
          }
          data-full={rowFull ? "" : undefined}
          data-celebrate={rowFull && celebrateRow ? "" : undefined}
          // 명세 72: 이 저장으로 60칸 판이 다 찼다 — 줄 아래에 여섯 줄 인장이 한 줄로(디자이너, .burst-row__board)
          data-board={rowFull && celebrateRow && row.boardDone ? "" : undefined}
          // 명세 72: 두 바퀴째부터 다 찬 줄의 끝 인장이 둘(도장판과 같은 말)
          data-round={(row.round ?? 1) >= 2 ? row.round : undefined}
          data-late={late(atOpen.row)}
        >
          {/* 줄을 다 채운 첫 순간에만: 팡의 금빛 가루 여덟 조각을 한 번 더 (같은 조각, 줄에서 퍼진다) */}
          {rowFull && celebrateRow && rowDust.map((b, i) => <Bit key={i} {...b} />)}
          <span className="burst-row__cells" aria-hidden>
            {row.filled.map((on, i) => (
              <span key={i} className="burst-row__cell" data-on={on || i === row.col ? "" : undefined} data-just={i === row.col ? "" : undefined} />
            ))}
          </span>
          {/* 명세 72: 판을 다 채운 저장 — 도장판 여섯 줄의 끝 인장을 한 줄로(왼쪽부터 하나씩 찍힌다). 두 바퀴째 판이면 인장이 두 겹(data-round) */}
          {rowFull && celebrateRow && row.boardDone && (
            <span className="burst-row__board" aria-hidden data-round={(row.round ?? 1) >= 2 ? row.round : undefined}>
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} style={{ "--i": i } as CSSProperties} />
              ))}
            </span>
          )}
          <span className="burst-row__text" aria-hidden>
            {rowFull && celebrateRow && row.boardDone
              ? boardLine
              : rowFull && celebrateRow
                ? `${roundTag}한 줄을 다 채웠어요`
                : rowRange ? `${rowRange} 열흘 · ${rowCount} / 10` : `이 줄 ${rowCount} / 10`}
          </span>
        </div>
      )}
    </div>
  );

  // 바깥 탭은 무시한다 — "확인" 버튼으로만 닫힌다 (v3.6). 이 오버레이 안의 금색 면 버튼이 이 화면의 하나
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="저장 완료"
      data-closing={phase === "closing" ? "" : undefined}
      data-waiting={waiting ? "" : undefined}
      aria-busy={waiting || undefined}
      className="burst-overlay fixed inset-0 z-50 flex flex-col items-center justify-center bg-paper/85 px-6"
    >
      {cardBlock}
      <p className="burst-text mt-6 text-center">
        <span className="block font-serif text-[22px] leading-snug text-ink">{ganjiKo}일 카드에 {when} 도장을 찍었어요</span>
        {happiness !== undefined && (
          <span className="burst-caption block">
            {when} 행복도 {happiness}점을 {ganjiKo}일 카드에 찍었어요{kept && `. ${when} 포인트도 해냈어요`}
          </span>
        )}
        {/* 명세 70: 절기 도장을 받은 저장에만 — 절기 이름 인장 + 한 줄. 모양은 디자이너(.burst-term) */}
        {term && celebrateTerm && (
          <span className="burst-term" data-late={late(atOpen.term)}>
            {/* 금빛 가루는 한 번 — 같은 저장으로 줄(명세 69)도 다 찼으면 줄 쪽 가루만 */}
            {!(rowFull && celebrateRow) && rowDust.map((b, i) => <Bit key={i} {...b} />)}
            <span className="burst-term__seal" aria-hidden>
              {term.name}
            </span>
            <span className="burst-term__text">{term.name} 도장을 받았어요</span>
          </span>
        )}
        {/* 명세 71: 행사 날(입춘 · 설날) 기록에만 — 행사 이름 인장 + 한 줄. 입춘은 그날 시작하는 해의 첫 도장. 모양은 디자이너(.burst-event) */}
        {event && celebrateEvent && (
          <span className="burst-event" data-event={event.key} data-late={late(atOpen.event)}>
            {/* 금빛 가루는 한 번 — 같은 저장으로 줄(명세 69)이나 절기(명세 70)가 찼으면 그쪽 가루만 */}
            {!(rowFull && celebrateRow) && !(term && celebrateTerm) && rowDust.map((b, i) => <Bit key={i} {...b} />)}
            <span className="burst-event__seal" aria-hidden>
              {event.name}
            </span>
            <span className="burst-event__text">{event.key === "ipchun" && event.yearKo ? `${event.yearKo}년 첫 도장을 찍었어요` : `${event.name} 도장을 찍었어요`}</span>
          </span>
        )}
        {/* 명세 65: 첫 주 안내 — "예상은 맞았을까?"(기록 7일)까지 남은 날 */}
        {unlockLeft !== undefined && unlockLeft >= 0 && (
          <span className="burst-unlock" data-late={late(atOpen.unlock)}>{unlockLeft > 0 ? `${unlockLeft}일 더 쓰면 운세와 내 하루를 견줘 볼 수 있어요` : "이제 운세와 내 하루를 견줘 볼 수 있어요"}</span>
        )}
      </p>
      <button type="button" onClick={() => setPhase("closing")} className="burst-ok gold-plate flex h-14 items-center justify-center rounded-xl text-[17px] font-bold text-gold-ink">
        확인
      </button>
    </div>,
    document.body,
  );
}
