# 사주카우 일기 — 앱인토스판

토스 앱의 WebView에서 열리는 미니앱(정적 파일 묶음). 화면 조각·스타일·계산은 `apps/diary`의 것을 고치지 않고 그대로 가져다 쓰고, 자료는 우리 서버의 `/api/toss/*` 창구에서 JSON으로 읽는다.

- 서버와의 약속: `apps/diary/src/lib/toss/contract.ts` (타입만 가져온다)
- 2026-12-02 현재: 화면은 가짜 서버(목)로 완성했다. 진짜 서버와 붙여 본 적은 없고, 토스 앱 안에서 연 적도 없다.

## 구조

| 곳 | 하는 일 |
| --- | --- |
| `vite.config.ts` | `@/…`를 `apps/diary/src`로 잇고, Next에 묶인 것만 `src/shims/`의 대역으로 바꾼다 |
| `src/router.ts` | 해시 라우터(`#/`, `#/write?date=…`, `#/intro`, `#/onboarding`, `#/welcome`, `#/settings`, `#/privacy`, `#/terms`). 그 밖의 주소는 "준비 중" |
| `src/api/client.ts` | 창구를 부르는 함수들. 토큰 보관(메모리 + 토스 `Storage`/`localStorage`), 401이면 세션을 한 번 다시 열고 재시도, 실패는 `ApiError`(약속의 `TossError`를 담는다) |
| `src/api/mock.ts` | 가짜 서버. `VITE_API_MOCK=1`일 때만 묶인다 |
| `src/toss/session.ts` | 토스 앱 안: `User.createAnonymousKeyAuthCode()` → `openSession({ authCode })`. 앱 밖: 개발 모드만 `devKey`, 운영 빌드는 "토스 앱에서 열어 주세요". AI 고지(첫 소개)를 확인했는지도 여기서 기억한다 |
| `src/shims/actions.ts` | 서버 액션 자리. `EntryForm`·`ProfileForm`·`VoteButtons`·`FortunePending`·`DeleteEntryButton`이 부르는 이름 그대로, 안에서는 `client.ts`를 부른다 |
| `src/shims/next-link.tsx`, `next-navigation.ts` | `next/link`·`next/navigation` 자리 → 해시 라우터 |
| `src/shims/sajucow.ts`, `paid-invite.tsx` | 나 탭 만세력 낱장 안의 sajucow.com 주소 · 유료 풀이 권유 자리(빈 것). 남는 "사주카우에서 더 보기" 칸은 `styles.css`가 숨긴다 |
| `src/screens/Me.tsx` | 나 탭(`#/me`, `?m=` 달 · `?view=grid` 60갑자 · `?d=&saved=&at=` 저장 직후 축하). `GET /api/toss/me` 하나로 그리고, 낱장은 서버에 더 묻지 않는다. 저장 · 지우기 뒤에는 웹처럼 여기로 온다 |
| `src/shims/google-start.tsx` | 온보딩 폼의 Google 버튼 자리(빈 것) — Google 로그인 코드가 묶음에 들어가지 않는다 |
| `src/screens/` | `Today` · `Write` · `Intro`(첫 소개 세 장 — AI 고지가 이 안에 있다, 명세 `apps/diary/docs/design/56-토스판-첫소개-세장.md`) · `Onboarding` · `Welcome` · `Settings` · `Legal`(앱인토스판 방침·약관 — 시행일 `LEGAL_EFFECTIVE`, 사업자 정보 `BUSINESS`는 주인이 채운다) · `Stack`(방침·약관을 보던 화면 위에 띄워 적던 값을 살려 둔다) · `Misc`(준비 중, 토스 앱 밖). 원래 `page.tsx`의 구조·글귀를 따르고 자료 읽기만 바꿨다 |

### 뒤로 가기 (토스 내비게이션 바)

토스 바의 뒤로 가기는 브라우저 히스토리를 한 칸 되돌리고, 더 없으면 미니앱을 닫는다. 그래서 이동을 둘로 나눈다(`router.ts`).

- 오늘 화면은 늘 깊이 0 — 오늘에서 뒤로 = 미니앱 종료. 오늘로 가는 이동은 새 칸을 쌓지 않고 쌓인 만큼 되돌린다.
- 오늘에서 들어간 화면(쓰기·나·생년월일 고치기)은 깊이 1. 그 안에서 옆으로 가는 이동(탭, 날짜 앞뒤)은 갈아 끼운다 → 뒤로 = 오늘.
- 개인정보처리방침·이용약관은 보던 화면 위에 한 칸 쌓는다 → 뒤로 = 보던 화면.
- 첫 소개(세 장 넘기기 포함) → 온보딩 → 환영 → 오늘은 전부 갈아 끼운다. 소개의 장 이동은 주소를 바꾸지 않는다.

### 앱인토스 규칙을 지키는 곳

- 로그인은 토스뿐: Google 버튼·"Google로 쓰던 분" 링크·연결 안내 카드를 넣지 않았다(`google-start.tsx`, `Onboarding.tsx`, `Today.tsx`).
- 밖으로 나가는 링크 없음: 가져다 쓴 조각의 바깥 주소 링크는 `styles.css`가 링크 노릇을 빼고 `router.ts`가 눌러도 막는다.
- 생성형 AI 고지: 첫 소개 세 장 안에 있다(1장 설명, 3장 시작 버튼 바로 위). 3장의 시작 버튼을 눌러야 기기에 `done`이 적히고, `done`이 아닌 기기는 `App.tsx`의 문이 소개 말고 어떤 화면도 그리지 않는다("건너뛰기"도 3장으로 간다). 진입하자마자 뜨는 바텀시트 · 모달이 아니라 화면 전체를 쓰는 한 장이다.
- 라이트 고정(`globals.css`의 `color-scheme: light` + `index.html` 메타), 핀치 줌 차단(`index.html`), 자체 뒤로 가기 버튼 없음.

## 환경 변수

`.env.example` 참고.

- `VITE_API_BASE`: 우리 서버 주소. 운영 빌드는 `.env.production`(또는 `.env.production.local`)에 적는다. **아직 정해지지 않았다.**
- `VITE_API_MOCK=1`: 가짜 서버. `.env.development`에 켜져 있어 `vite`(dev)와 `vite build --mode development`에서 쓰인다.

## 가짜 서버로 보기

```
npm install
npx vite                       # 또는: npx vite build --mode development && npx vite preview --port 5183
```

주소의 `?mock=`으로 시작 상태를 고른다(새로 고치면 처음으로 돌아간다). 예: `http://localhost:5183/?mock=ready`

| 값 | 상태 |
| --- | --- |
| `new`(기본) | 처음 온 사람 — 첫 소개 세 장 → 온보딩 → 환영 → 오늘(운세 만드는 중 → 약 6초 뒤 완성) |
| `ready` | 프로필·운세 있음, 오늘 기록 없음, 어젯밤 쪽지 있음 |
| `written` | 오늘 기록 있음 |
| `empty` | 프로필 · 운세 있음, 기록 0개 (나 탭의 "첫 기록" 카드) |
| `many` | 기록 50개(지난 60일) + 운세 점수 · 맞아요/아니에요 (나 탭의 물음 인장 · 통계가 다 열린다) |
| `gap` | 어제가 비어 있음 |
| `long` | 여드레 넘게 비움 |
| `pending` | 운세 만드는 중 |
| `expired` | 첫 호출이 401 → 세션 다시 열고 재시도 |
| `error` | 세션 말고 전부 500 |

운세 글은 `src/fixtures/fortune.json`(가상 인물의 틀 글, 모델 호출 없음). 다시 만들기: `apps/diary`에서 `npx vitest run --config vitest.scripts.config.ts scripts/toss-fixture.migrate.ts`.

## 운영 빌드

```
npx tsc --noEmit
npx vite build      # dist/ (목 없음. 브라우저에서 열면 "토스 앱에서 열어 주세요")
npx ait build       # sajucow-diary.ait
```

`apps-in-toss.config.ts`의 `appName`은 임시다. 콘솔에 등록하면 바꿀 수 없으니 정한 뒤 고친다.

## 아직 확인하지 못한 것

- 토스 앱 안에서의 동작 전부: 인증 코드 발급, `Storage`, 내비게이션 바의 뒤로 가기, 정적 파일의 절대 경로(`/ui/…`, `/faces/…`), 글꼴 CDN 접근.
- 진짜 서버와의 연결(CORS, 토큰, 오류 모양).
- 이용 통계, 알림은 아직 없다. 개인정보처리방침·이용약관(`src/screens/Legal.tsx`)은 앱인토스판으로 다시 썼지만 법률 검토를 받지 않았다. 통계를 붙이거나 토스 연결 끊기 창구가 생기면 그 글도 같이 고친다.
