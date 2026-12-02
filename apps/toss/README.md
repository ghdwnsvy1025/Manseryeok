# 사주카우 일기 — 앱인토스판 (기술 시험)

2026-12-02에 만든 시험용 뼈대다. 아직 미니앱이 아니다 — "사주 일기의 화면 조각을 서버 없이 정적 묶음으로 그려 토스에 올릴 수 있는가"만 확인했다.

## 확인한 것
- `apps/diary`의 운세 카드(`FortuneCard`)와 스타일(`globals.css`, 키트 이미지)을 고치지 않고 그대로 가져와 Vite로 정적 빌드가 된다.
- `ait build`가 그 결과를 `sajucow-diary.ait`(약 28MB, 한도 100MB)로 포장한다.
- SDK(`@apps-in-toss/web-framework` 3.12.1)에 `getAnonymousKey`, `User.createAnonymousKeyAuthCode`, `Notification.requestAgreement`가 있다.

## 확인하지 못한 것
- 토스 앱 안에서 실제로 열리는지(콘솔 가입 → `ait deploy` → QR 테스트가 필요하다).
- 사용자 식별키로 우리 서버에 로그인하는 흐름, 우리 API의 CORS, 푸시.

## 구조
- `vite.config.ts`: `@/…`를 `apps/diary/src`로 잇고, Next에 묶인 것만 `src/shims/`의 얇은 대역으로 바꾼다(`next/link`, `next/navigation`, 서버 액션, 이용 통계).
- `src/fixtures/fortune.json`: 가상 인물의 운세 재료(모델 호출 없음). 다시 만들기: `apps/diary`에서 `npx vitest run --config vitest.scripts.config.ts scripts/toss-fixture.migrate.ts`.
- `apps-in-toss.config.ts`: `appName`은 임시다. 콘솔에 등록하면 바꿀 수 없으니 정한 뒤 고친다.

## 돌려 보기
```
npm install
npx vite build      # dist/
npx ait build       # sajucow-diary.ait
npx vite preview --port 5183
```
