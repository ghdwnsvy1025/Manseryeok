import type { DayQuestion as Question, LookBack } from "@/lib/stats/question";

/**
 * 명세 75 (2026-12-17 주인 "올리기전에 7판 먼저 추천대로 해줘"): 오늘의 질문 + 60일 전 같은 날의 한 줄.
 * 오늘 화면(웹 app/page.tsx · 토스 screens/Today.tsx)의 쓰기 카드 안 — 안내 줄과 금색 버튼 사이. 새 칸이 아니다.
 * 지난 한 줄은 그날 내가 쓴 글이라 손글씨. 화면에만 가고 운세 글감에는 안 간다. 모양은 디자이너(.day-question*)
 */
export function DayQuestion({ question, lookBack = null }: { question: Question; lookBack?: LookBack | null }) {
  return (
    <div className="day-question">
      <p className="day-question__q">
        <span className="day-question__tag">{question.tag}</span>
        <span className="day-question__text">{question.text}</span>
      </p>
      {lookBack && (
        <p className="day-question__back">
          <span className="day-question__when">
            {lookBack.daysAgo}일 전 {lookBack.ganjiKo}일의 나
          </span>
          <q className="day-question__note">{lookBack.note}</q>
        </p>
      )}
    </div>
  );
}
