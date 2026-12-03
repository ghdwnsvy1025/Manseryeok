// /api/toss/* 창구가 일부러 내는 오류. 창구 공통(http.ts)이 잡아 `TossError` JSON으로 바꾼다.
// 여기 담는 문구는 사용자에게 그대로 간다 — 내부 사정(표 이름, 환경변수, 원래 오류 문구)을 넣지 않는다.

export class TossHttpError extends Error {
  readonly status: number;
  readonly field?: string;
  constructor(status: number, message: string, field?: string) {
    super(message);
    this.name = "TossHttpError";
    this.status = status;
    this.field = field;
  }
}

/** 토스 서버와의 교환(mTLS)이 아직 설정되지 않았다 — 인증서 환경변수가 없거나 PEM이 아니다 */
export class TossNotConfiguredError extends Error {
  constructor(what: string) {
    super(`앱인토스 교환이 아직 설정 전이다: ${what}`);
    this.name = "TossNotConfiguredError";
  }
}

/** 교환 코드가 없던 때의 오류. 2026-12-03 exchange.ts 구현 뒤로는 던지는 곳이 없다 (http.ts의 갈래만 남아 있다) */
export class TossExchangeNotImplementedError extends Error {
  constructor() {
    super("앱인토스 authCode 교환이 아직 구현되지 않았다");
    this.name = "TossExchangeNotImplementedError";
  }
}
