import Link from "next/link";
import { Booting } from "@/components/Booting";
import { getUser } from "@/lib/supabase/server";
import { getSajuProfile } from "@/lib/db";
import { safeNext as checkNext } from "@/lib/safeNext";
import { ProfileForm } from "./ProfileForm";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { supabase, user } = await getUser();
  const safeNext = checkNext(next);

  // 세션이 아직 없는 첫 요청: 리디렉트하지 않고 뼈대만 그린다 (docs/ANON_START.md 1절, B2)
  if (!user) return <Booting title="태어난 날을 적어요" cards={1} />;

  const existing = await getSajuProfile(supabase, user.id);
  // 익명 사용자는 이름을 묻지 않는다 ("손님"). Google 사용자나 이미 이름을 둔 사람은 묻는다
  const askName = !user.is_anonymous || Boolean(existing && existing.name !== "손님");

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
      {/* 한지 카드 한 장 안에 입력칸 (v3.3 — 양식지 없음) */}
      <section className="card-frame card-paper p-5">
      <ProfileForm
        next={safeNext}
        askName={askName}
        submitLabel={existing ? "저장" : "내 카드 보기"}
        offerGoogle={!existing && Boolean(user.is_anonymous)}
        initial={
          existing
            ? {
                name: existing.name,
                gender: existing.gender,
                calendar: existing.calendar,
                isLeapMonth: existing.is_leap_month,
                birthYear: String(existing.birth_year),
                birthMonth: String(existing.birth_month),
                birthDay: String(existing.birth_day),
                birthHour: existing.birth_hour === null ? "" : String(existing.birth_hour),
                birthMinute: existing.birth_minute === null ? "" : String(existing.birth_minute),
                timeUnknown: existing.birth_hour === null,
                city: existing.city,
              }
            : null
        }
      />
      {/* 첫 온보딩(익명)만: 다른 기기에서 Google로 쓰던 사람이 생년월일을 다시 넣지 않고 자기 기록으로 돌아가는 길 (전체검토 D-H-1) */}
      {!existing && user.is_anonymous && (
        <p className="mt-4 text-center text-[14px] text-muted">
          이미 Google로 쓰던 분은{" "}
          <Link href={`/login?next=${encodeURIComponent(safeNext)}`} className="tap underline underline-offset-4">
            여기서 로그인
          </Link>
          해요.
        </p>
      )}
      {/* 편집 모드(프로필이 이미 있을 때)만: 취소 글자 링크 + 경고 한 줄 (전수조사 C) */}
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
