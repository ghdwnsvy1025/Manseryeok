import type { ReactNode } from "react";
import { SheetTrigger } from "@/components/Sheet";
import { HappyPentagon } from "@/components/HappyPentagon";
import type { HappyWhen } from "@/lib/stats/insight";

/** "2026-11-23" → "11.23" */
const shortDate = (date: string): string => `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`;

/**
 * 나 탭 물음 인장 둘 (명세 47, 톤 v3.51): "나는 언제 행복했지?" · "예상은 맞았을까?" — 통계를 늘어놓지 않고 궁금한 것에 답한다.
 * 운세 카드의 인장(네모 테 + 명조 글자)을 버튼 크기로 키운 것, 나란히 두 칸. 좋음 · 조심의 뜻이 없는 물음이라 옥색 · 주홍이 아니라 먹.
 * 잠김(기록 7일 전): 옅은 테 + "기록 7일이면 열려요", 눌러도 열리지 않는다. 열림: 누르면 답 낱장(Sheet)이 올라온다.
 */
export function InsightSeals({ open, left }: { open: boolean; /** 열릴 때까지 남은 기록 날 수 */ left: number }) {
  const seals = [
    { target: "sheet-happy", lines: ["나는 언제", "행복했지?"] },
    { target: "sheet-versus", lines: ["예상은", "맞았을까?"] },
  ];
  return (
    <section className="ask-seals" aria-label="내 기록에 묻기">
      {seals.map((s) => (
        <SheetTrigger key={s.target} target={s.target} locked={!open} className="ask-seal" aria-label={`${s.lines.join(" ")}${open ? "" : `, 기록 7일이면 열려요. ${left}일 남았어요`}`}>
          <span className="ask-seal__q">
            {s.lines.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </span>
          {!open && <span className="ask-seal__lock">기록 7일이면 열려요</span>}
        </SheetTrigger>
      ))}
    </section>
  );
}

/**
 * "나는 언제 행복했지?" 낱장의 안 (명세 47 Q17 → 명세 49, 톤 v3.53): 두 날(가장 행복했던 날 · 힘들었던 날) → 행복도 그래프 → 괘선 → "어떤 날에 행복했나".
 * 앱 주인: "표현하는 기운~책임의 기운 값이 있는데 이게 뭔지 모르겠어" — 줄마다 그런 날이 어떤 날인지(hint)를 큰 글씨로, 갈래 낱말(word)은 작게,
 * 숫자 앞에는 반드시 "평균". 막대는 그대로(평균, 10이 끝 — 1등만 옥색). 3일 미만인 줄은 옅게, 평균 대신 "N일뿐이라 아직 몰라요".
 * 명세 54(톤 v3.58, 앱 주인 "가시성이 좋지 않아. 차라리 5각형 그래프로"): 다섯 줄 막대 → 오각형 하나(HappyPentagon, 자는 내 평균 ± 2) + 풀이 다섯 줄.
 */
export function HappyAnswer({ happy, days, chart }: { happy: HappyWhen; /** 두 날 (BestWorstDays) */ days: ReactNode; /** 행복도 그래프 (HappinessChart variant="happy") */ chart: ReactNode }) {
  return (
    <div className="answer">
      {days}
      <div className="answer__graph">{chart}</div>
      <section className="answer__when" aria-labelledby="happy-when-title">
        <h3 id="happy-when-title" className="answer__h">
          어떤 날에 행복했나
        </h3>
        <p className="answer__how">날마다 들어오는 기운이 달라요. 기운별로 그날의 내 행복도를 평균 냈어요</p>
        <p className="answer__lead" data-empty={happy.sentence ? undefined : ""}>
          {happy.sentence ?? "아직 뚜렷한 차이가 없어요. 기록이 더 쌓이면 보여요"}
        </p>
        <HappyPentagon happy={happy} />
        <p className="answer__foot">하루에 두 기운이 같이 들어오기도 해서, 날 수를 더하면 기록한 날보다 많아요</p>
      </section>
    </div>
  );
}

// "예상은 맞았을까?" 낱장의 안은 VersusWords.tsx가 그린다 (명세 60 → 66: 좋을 날로 본 날만, 채점 기호 대신 말)
