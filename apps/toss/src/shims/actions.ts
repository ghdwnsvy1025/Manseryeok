// 시험용 대역: 서버 액션 자리. 본 작업에서는 우리 서버의 API를 부르는 함수로 바뀐다
export async function fortuneVoteAction(_date: string, _vote: 1 | -1 | 0, _reason?: string | null): Promise<{ ok: boolean }> {
  return { ok: true };
}
export async function fortuneReadyAction(): Promise<boolean> {
  return true;
}
