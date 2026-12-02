// 생년월일 입력 ← apps/diary/src/app/onboarding/page.tsx + ProfileForm(고치지 않고 그대로).
// 뺀 것: Google 버튼(offerGoogle) · "이미 Google로 쓰던 분은 여기서 로그인" — 앱인토스는 토스 로그인만 허용한다.
import Link from "next/link";
import ErrorScreen from "@/app/error";
import { ProfileForm } from "@/app/onboarding/ProfileForm";
import { PageSkeleton } from "@/components/PageSkeleton";
import { safeNext as checkNext } from "@/lib/safeNext";
import { getProfile } from "../api/client";
import { useRoute } from "../router";
import { useLoad } from "./useLoad";

export function Onboarding() {
  const route = useRoute();
  const safeNext = checkNext(new URLSearchParams(route.search).get("next"));
  // 없으면(404) null — 처음 한 번. 있으면 고치기
  const { data, error, retry } = useLoad(async () => ({ existing: await getProfile() }), "onboarding");

  if (error) return <ErrorScreen error={error} reset={retry} />;
  if (!data) return <PageSkeleton title="태어난 날을 적어요" cards={1} />;

  const existing = data.existing;
  // 토스 사용자는 이름을 묻지 않는다("손님"). 이미 이름을 둔 사람만 묻는다 (원래 화면의 익명 사용자 규칙)
  const askName = Boolean(existing && existing.name !== "손님");
  const b = existing?.birth;

  return (
    <main>
      <header className="mb-6">
        <p className="text-sm text-muted">{existing ? "생년월일 고치기" : "처음 한 번만"}</p>
        <h1 className="mt-1 font-serif text-[26px] leading-snug">태어난 날을 적어요</h1>
        <p className="mt-2 text-[15px] text-muted">내 사주로 오늘 운세를 계산해요. 다른 사용자에게는 보이지 않아요.</p>
        {!existing && (
          <p className="mt-2 text-sm text-muted">
            시작하면{" "}
            <Link href="/privacy" className="tap underline underline-offset-4">
              개인정보처리방침
            </Link>
            과{" "}
            <Link href="/terms" className="tap underline underline-offset-4">
              이용약관
            </Link>
            에 동의한 것으로 봐요. 만 14세 이상만 쓸 수 있어요.
          </p>
        )}
      </header>
      {/* 한지 카드 한 장 안에 입력칸 */}
      <section className="card-frame card-paper p-5">
        <ProfileForm
          next={safeNext}
          askName={askName}
          submitLabel={existing ? "저장" : "내 카드 보기"}
          offerGoogle={false}
          initial={
            existing && b
              ? {
                  name: existing.name,
                  gender: b.gender,
                  calendar: b.calendar,
                  isLeapMonth: b.isLeapMonth,
                  birthYear: String(b.birthYear),
                  birthMonth: String(b.birthMonth),
                  birthDay: String(b.birthDay),
                  birthHour: b.birthHour === null ? "" : String(b.birthHour),
                  birthMinute: b.birthMinute === null ? "" : String(b.birthMinute),
                  timeUnknown: b.birthHour === null,
                  city: b.city,
                }
              : null
          }
        />
        {/* 편집 모드만: 취소 글자 링크 + 경고 한 줄 */}
        {existing && (
          <div className="mt-4 flex flex-col items-center gap-1 text-center">
            <Link href={safeNext} className="tap text-sm text-muted underline underline-offset-4">
              취소
            </Link>
            <p className="text-[14px] text-muted">생년월일을 바꾸면 내 캐릭터와 운세가 바뀌어요.</p>
          </div>
        )}
      </section>
    </main>
  );
}
