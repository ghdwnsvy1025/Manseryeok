// 설정 ← apps/diary/src/app/settings/page.tsx. 한지 카드 한 장에 목록 — 모양·글귀는 그대로, 자료 읽기만 getProfile()로 바꿨다.
// 남긴 것: 이름(NameForm 그대로) · 생년월일 고치기 · 기록과 생년월일 모두 지우기 · 약관·방침 · 문의처.
// 뺀 것: Google 연결 · 로그아웃(토스 로그인만 쓴다), 알림(웹 푸시), 앱으로 두기(홈 화면 설치 안내).
import { useEffect, useState } from "react";
import Link from "next/link";
import ErrorScreen from "@/app/error";
import { CONFIRM_WINDOW_MS } from "@/components/ClearAllButton";
import { NameForm } from "@/components/NameForm";
import { PageSkeleton } from "@/components/PageSkeleton";
import { deleteAccount, getProfile } from "../api/client";
import { navigate } from "../router";
import { forgetDevice } from "../toss/session";
import { CONTACT_NAME } from "./Legal";
import { useLoad } from "./useLoad";

const card = "card-frame card-paper";
/** 카드 안 목록의 한 줄. 줄 사이는 괘선 색의 얇은 선 */
const row = "border-t border-line/25 px-5 py-5 first:border-t-0";

/**
 * "기록과 생년월일 모두 지우기" — ClearAllButton(apps/diary)과 같은 두 번 누르기(5초 안에 다시 눌러야 지운다).
 * 그 조각을 그대로 쓰지 않은 까닭: 두 번째 라벨에 기록 수가 들어가는데 이 판의 창구에는 기록 수를 주는 곳이 없다.
 * 지우는 일: DELETE /account(서버의 기록·생년월일·계정) → 이 기기의 토큰과 AI 고지 기억 → 첫 화면(오늘 → 생년월일 입력).
 */
function ClearAll() {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), CONFIRM_WINDOW_MS);
    return () => window.clearTimeout(t);
  }, [armed]);

  async function press() {
    if (!armed) {
      setFailed(false);
      setArmed(true);
      return;
    }
    setArmed(false);
    setBusy(true);
    try {
      await deleteAccount();
    } catch (e) {
      console.error("기록 모두 지우기 실패", e);
      setBusy(false);
      setFailed(true);
      return;
    }
    await forgetDevice();
    // 쌓인 히스토리를 되돌려 오늘 자리(깊이 0)로. 오늘 화면이 세션을 새로 열고, 생년월일이 없으니 입력 화면으로 보낸다
    navigate("/");
  }

  return (
    <>
      <button
        type="button"
        onClick={press}
        disabled={busy}
        aria-live="polite"
        className={`tap text-left text-sm underline underline-offset-4 disabled:opacity-60 ${armed ? "font-bold text-danger" : "text-danger"}`}
      >
        {busy ? "지우는 중…" : armed ? "정말 지우기 — 기록과 생년월일이 모두 사라져요" : "기록과 생년월일 모두 지우기"}
      </button>
      <p className="mt-2 text-sm text-muted">기록과 생년월일을 모두 지우고 처음 상태로 돌아가요. 되돌릴 수 없어요.</p>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-danger">
          지우지 못했어요. 잠시 뒤 다시 눌러 주세요.
        </p>
      )}
    </>
  );
}

export function Settings() {
  const { data, error, retry } = useLoad(async () => ({ profile: await getProfile() }), "settings");

  if (error) return <ErrorScreen error={error} reset={retry} />;
  if (!data) return <PageSkeleton title="설정" cards={3} />;

  const profile = data.profile;
  const b = profile?.birth;

  return (
    <main className="flex flex-col gap-5">
      <header className="flex items-baseline justify-between">
        <h1 className="font-serif text-[26px] leading-snug">설정</h1>
        <Link href="/me" className="tap text-sm text-muted underline underline-offset-4">
          ← 나
        </Link>
      </header>

      <section className={card}>
        {/* 이름 — 기본값 "손님"은 빈 칸으로 보인다 */}
        {profile && (
          <div className={row}>
            <h2 className="font-serif text-[20px] leading-snug">이름</h2>
            <NameForm current={profile.name} />
          </div>
        )}

        <div className={row}>
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-[20px] leading-snug">생년월일</h2>
            <Link href="/onboarding?next=/settings" className="tap text-sm text-muted underline underline-offset-4">
              {b ? "고치기" : "넣기"}
            </Link>
          </div>
          <p className="mt-2 font-serif text-[17px] text-ink">
            {b
              ? `${b.calendar === "lunar" ? "음력" : "양력"} ${b.birthYear}.${b.birthMonth}.${b.birthDay}${
                  b.birthHour !== null ? ` ${String(b.birthHour).padStart(2, "0")}:${String(b.birthMinute ?? 0).padStart(2, "0")}` : " 시간 모름"
                }`
              : "아직 넣지 않았어요."}
          </p>
        </div>

        <div className={`${row} py-4`}>
          <ClearAll />
        </div>

        {/* 안내 글과 문의처. 미니앱 밖으로 나가는 링크는 둘 수 없어 문의처는 글자로만 적는다 */}
        <div className={`${row} flex flex-wrap gap-x-5 gap-y-2 py-4 text-sm text-muted`}>
          <Link href="/privacy" className="tap underline underline-offset-4">
            개인정보처리방침
          </Link>
          <Link href="/terms" className="tap underline underline-offset-4">
            이용약관
          </Link>
          <span>문의: {CONTACT_NAME}</span>
        </div>
      </section>
    </main>
  );
}
