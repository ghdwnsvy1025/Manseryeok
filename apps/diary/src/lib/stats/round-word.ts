// 명세 72 두 바퀴째: 바퀴 수를 읽는 말. 가져오는 것이 없어 화면 조각(클라이언트)에서도 가볍게 쓴다.
const ORDINAL = ["", "첫", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];

/** 2 → "두 바퀴째", 11 → "11 바퀴째" */
export function roundWord(round: number): string {
  return `${round <= 10 ? ORDINAL[round] : round} 바퀴째`;
}
