import type { ReactNode } from "react";
import Link from "next/link";
import { moodTone } from "@/lib/entry";
import { CelebrateOnMount } from "@/components/CelebrateOnMount";
import type { TermProgress } from "@/lib/stats/jeolgi";
import type { AlbumRound } from "@/lib/stats/ganji";
import { roundWord } from "@/lib/stats/round-word";

interface Props {
  entry: { happiness: number; moods: string[]; note: string | null };
  /** 오늘 날짜 (고치기 링크) */
  today: string;
  /** 오늘 간지 한글 ("을묘") — 카드 획득 줄 */
  ganjiKo: string;
  /** 오늘 간지로 기록한 횟수(오늘 포함). 1이면 처음 만난 카드 */
  sameGanjiTimes: number;
  /** 지금까지 만난 카드 수(기록이 있는 간지 수, 60장 중) */
  metCards: number;
  /** 연속 기록 일수 — term이 없을 때(옛 토스 서버)만 칩으로 */
  streak: number;
  /** 명세 70 (2026-12-17 주인 "절기 칸으로 바꾸기"): 오늘이 든 절기의 진척. 있으면 칩이 "대설 ●●●○○" — 연속 날 수는 나 탭 머리에만 */
  term?: TermProgress | null;
  /** 명세 72: 모은 카드 판의 지금 바퀴. 2 이상이면 "모은 카드 N / 60장" 대신 "두 바퀴째 N / 60칸"(없으면 첫 판) */
  round?: AlbumRound | null;
  /** 방금 저장하고 돌아왔는지 — "저장했어요" 줄이 150ms 늦게 나타난다 */
  justSaved: boolean;
  /** 카드 맨 아래에 붙는 한 줄 (명세 55 — 어제가 비었을 때 "어제 것도 남기기"). 부모가 그려 넘긴다 */
  below?: ReactNode;
}

const ORDINAL = ["", "첫", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];

/**
 * 오늘의 기록 — 일기장의 오늘 페이지 (톤 v3 → 02 v3.7 → v3.12).
 * 숫자가 주인공: 행복도 Song Myung 56px 가운데. 기분 띠지는 data-tone(긍정 금빛 · 무덤덤 · 부정 남색).
 * 메모는 괘선 두 줄 사이에 손글씨로 — 없으면 괘선째 생략. (2026-10-31 "오늘 포인트" 줄·"하면 좋아요" 칩은 뺐다)
 * 맨 아래 두 줄 (2026-10-09 Q4 = C, 내일 간지 대신): 카드 획득 / 지표. 모양은 디자이너(.entry-news*).
 */
export function TodayEntryCard({ entry, today, ganjiKo, sameGanjiTimes, metCards, streak, term = null, round = null, justSaved, below }: Props) {
  const nth = sameGanjiTimes <= 10 ? `${ORDINAL[sameGanjiTimes]} 번째` : `${sameGanjiTimes}번째`;
  const cardLine = sameGanjiTimes <= 1 ? `${ganjiKo} 카드를 처음 만났어요` : `${ganjiKo} 카드에 ${nth} 도장을 찍었어요`;
  return (
    <section className="card-frame card-light card-paper p-5">
      {justSaved && <p className="saved-line mb-2 text-sm font-bold text-moss">저장했어요</p>}
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm text-muted">오늘의 기록</h2>
        <Link href={`/write?date=${today}`} className="tap text-sm text-muted underline underline-offset-4">
          고치기
        </Link>
      </div>

      {/* 2026-10-31 사용자 Q3: 큰 숫자 대신 분홍 막대(10점 기준) + 옆에 작은 숫자. 쓰기 화면과 같은 .happy-bar */}
      <div className="today-happy mt-3 flex items-center gap-3">
        <span className="shrink-0 text-[13px] text-muted">행복도</span>
        <span className="happy-bar flex-1" role="meter" aria-label="행복도" aria-valuemin={0} aria-valuemax={10} aria-valuenow={entry.happiness} style={{ "--h": entry.happiness / 10 } as React.CSSProperties}>
          <span className="happy-bar__fill" />
        </span>
        <span className="today-happy__num shrink-0 font-serif text-[22px] tabular-nums text-ink">
          {entry.happiness}
          <span className="ml-0.5 font-sans text-[13px] text-muted">/10</span>
        </span>
      </div>

      {entry.moods.length > 0 && (
        <ul className="mt-3 flex flex-wrap justify-center gap-2" aria-label="기분">
          {entry.moods.map((m) => (
            <li key={m} data-tone={moodTone(m)} className="tag tag--on h-8 px-1 text-[14px] text-paper-2">
              {m}
            </li>
          ))}
        </ul>
      )}

      {/* 메모가 없으면 괘선까지 통째로 생략한다 — 빈 자리는 비운다 (v3.7) */}
      {/* v3.16 버그 수정: 메모 위·아래 붓선을 뺐다. 편지지 괘선 + 아래 소식 줄의 붓선이 겹쳐 선이 4~5개로 보였다(메모 아래 붓선과 소식 붓선이 붙어 두 줄) */}
      {entry.note && <p className="ruled mt-4 line-clamp-3 font-hand text-[17px] break-keep text-ink">{entry.note}</p>}

      {/* v3.13: 점 대신 줄맞춤 — 첫 줄 카드 소식, 그 아래 이름–값 줄(오늘 포인트 · 모은 카드 + 막대), 맨 아래 지표 칩 */}
      <div className="entry-news mt-4">
        <p className="entry-news__card" data-first={sameGanjiTimes <= 1 ? "" : undefined}>
          {cardLine}
          {/* v3.20 보상 순간: 저장 직후 카드 첫 만남이면 금빛 가루 한 번 */}
          {justSaved && sameGanjiTimes <= 1 && <CelebrateOnMount id={`first:${today}`} delay={900} />}
        </p>
        <dl className="kv mt-2">
          <div className="kv__row">
            {/* 명세 72: 60칸을 다 모은 뒤에는 같은 판의 두 바퀴째 */}
            <dt>{round && round.round >= 2 ? roundWord(round.round) : "모은 카드"}</dt>
            <dd>
              {round && round.round >= 2 ? `${round.filled} / 60칸` : `${metCards} / 60장`}
              <span className="kv__bar" aria-hidden>
                <span style={{ width: `${((round && round.round >= 2 ? round.filled : metCards) / 60) * 100}%` }} />
              </span>
            </dd>
          </div>
        </dl>
        <ul className="entry-news__chips" aria-label="지표">
          {term ? (
            // 명세 70: 절기 다섯 칸 — 이어서 쓸 필요 없이 이 절기 안 아무 날이나 다섯 날. 모양은 디자이너(.term-chip)
            <li className="chip term-chip" data-done={term.done ? "" : undefined} aria-label={term.done ? `${term.name} 도장을 받았어요` : `${term.name} 다섯 날 중 ${Math.min(term.count, term.need)}날`}>
              <span className="term-chip__name" aria-hidden>
                {term.name}
              </span>
              <span className="term-chip__dots" aria-hidden>
                {Array.from({ length: term.need }, (_, i) => (
                  <span key={i} data-on={i < term.count ? "" : undefined} />
                ))}
              </span>
            </li>
          ) : (
            <li className="chip" data-milestone={[7, 30, 100].includes(streak) ? "" : undefined}>
              연속 {streak}일
              {/* v3.20 보상 순간: 연속 7·30·100일 */}
              {justSaved && [7, 30, 100].includes(streak) && <CelebrateOnMount id={`streak:${today}:${streak}`} delay={1300} />}
            </li>
          )}
        </ul>
      </div>
      {below}
    </section>
  );
}
