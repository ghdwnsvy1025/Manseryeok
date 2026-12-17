import type { Metadata } from "next";
import { CornerClose } from "@/components/CornerButton";
import { ContactLink, LegalBlock, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "개인정보처리방침, 사주카우 일기" };

/**
 * 개인정보처리방침 (2026-12-02). 코드가 실제로 받는 것 · 보내는 곳을 그대로 적는다 — 바꾸면 이 글도 같이 고친다.
 *   받는 것: night_saju_profiles(생년월일시 · 태어난 곳 · 성별 · 이름), night_entries(행복도 · 있었던 일 · 기분 · 한 줄 · 쪽지),
 *            night_fortune_feedback(맞아요/아니에요), 알림 구독(web_push), Google 연결 시 이메일
 *   보내는 곳: Supabase(저장 · 로그인), Vercel(사이트), Anthropic(운세 글 — lib/fortune/brief.ts · v5.ts: 사주 계산 값과 기분 · 있었던 일에서 뽑은 한 줄.
 *            생년월일 · 이름 · 한 줄 메모는 보내지 않는다), PostHog 미국(lib/analytics — 이름 붙인 이벤트, 행복도 숫자와 첫 기분 이름 포함), 브라우저 푸시 서비스
 */
export default function PrivacyPage() {
  return (
    <LegalPage title="개인정보처리방침" effective="2026년 12월 2일" corner={<CornerClose to="back" />}>
      <LegalBlock title="무엇을 받나요">
        <p>운세를 계산하고 기록을 보관하는 데 필요한 것만 받아요.</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>태어난 날과 시각, 태어난 곳(도시), 성별</li>
          <li>이름(설정에서 적었을 때만)</li>
          <li>밤에 남기는 기록: 행복도, 오늘 있었던 일, 기분, 오늘의 한마디, 일기, 내일의 나에게 남기는 말</li>
          <li>운세 아래의 &quot;맞아요, 아니에요&quot; 답</li>
          <li>Google로 연결했을 때: Google 계정의 이메일 주소</li>
          <li>저녁 알림을 켰을 때: 이 기기로 알림을 보내는 데 필요한 주소값</li>
        </ul>
        <p>가입 없이 시작하면 이름도 이메일도 받지 않아요. 이 기기에 묶인 손님 계정으로 기록을 보관해요.</p>
      </LegalBlock>

      <LegalBlock title="일기에 적은 글은 밖으로 나가지 않아요">
        <p>&quot;오늘의 한마디&quot;, &quot;일기&quot;, &quot;내일의 나에게&quot;에 적은 글은 다른 사용자에게 보이지 않아요. 공개되는 화면도, 공유 기능도 없어요.</p>
        <p>이 글은 운세를 쓰는 AI에게 보내지 않고, 이용 통계에도 넣지 않아요. 통계에는 글이 있었는지와 길이가 어느 정도였는지만 남아요.</p>
        <p>글은 내 계정으로만 읽고 쓸 수 있게 저장소에서 막아 두었어요.</p>
      </LegalBlock>

      <LegalBlock title="어디에 쓰나요">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>태어난 날과 시각, 곳, 성별: 사주를 계산하고 오늘의 운세를 만드는 데</li>
          <li>기록: 나 탭의 달력과 통계를 보여 주고, 운세 옆에 지난 기록을 되비추는 데</li>
          <li>이메일: 기기를 바꿔도 같은 기록을 찾을 수 있게 하는 데</li>
          <li>알림 주소값: 기록하지 않은 날 밤에 한 번 알려 드리는 데</li>
        </ul>
        <p>광고를 보여 주거나 다른 곳에 팔지 않아요.</p>
      </LegalBlock>

      <LegalBlock title="누가 볼 수 있나요">
        <p>다른 사용자에게는 보이지 않아요. 기록은 본인 계정으로만 읽고 쓸 수 있게 막아 두었어요.</p>
        <p>서비스를 운영하는 사주카우는 문제를 고치거나 합계 통계를 낼 때 저장된 자료에 접근할 수 있어요. 한 사람의 기록을 들여다보는 일은 문의에 답하거나 오류를 고칠 때로 한정해요.</p>
      </LegalBlock>

      <LegalBlock title="어디에 맡기나요">
        <p>서비스를 돌리는 데 아래 회사들의 서버를 써요. 일부는 한국 밖에 있어요.</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Supabase: 기록과 생년월일을 저장하고 로그인을 처리해요</li>
          <li>Vercel: 이 사이트를 띄워요</li>
          <li>
            Anthropic(미국): 오늘의 운세 글을 써요. 사주 계산에서 나온 값과, 지난 기록의 기분이나 있었던 일에서 뽑은 한 줄이 가요. 태어난 날짜 자체, 이름, 한마디와 일기에 적은 글은 보내지 않아요
          </li>
          <li>
            PostHog(미국): 어느 화면이 열리고 어떤 버튼이 눌리는지 통계를 모아요. 저장할 때 고른 행복도 숫자와 첫 번째 기분 이름이 함께 가요. 태어난 날, 이름, 적은 글은 보내지 않고, 화면 녹화와 자동 수집은 꺼 두었어요
          </li>
          <li>브라우저 회사의 알림 서비스(Google, Apple, Mozilla): 저녁 알림을 켰을 때만 알림 문구가 지나가요</li>
          <li>Google: Google로 연결할 때 로그인을 확인해요</li>
        </ul>
      </LegalBlock>

      <LegalBlock title="얼마나 남아 있나요">
        <p>지우기 전까지 남아요. 오래 쓰지 않았다고 저절로 지우지는 않아요.</p>
        <p>이용 통계는 PostHog의 보존 기간 동안 남았다가 지워져요.</p>
      </LegalBlock>

      <LegalBlock title="지우고 싶으면">
        <p>기록 하나는 그 날의 고치기 화면에서 지울 수 있어요.</p>
        <p>나 탭의 설정 맨 아래 &quot;기록과 생년월일 모두 지우기&quot;를 누르면 기록, 생년월일, 계정이 모두 지워져요. Google로 연결한 계정도 같아요. 되돌릴 수 없어요.</p>
        <p>
          직접 지우기 어렵거나 궁금한 것이 있으면 <ContactLink />로 말해 주세요.
        </p>
      </LegalBlock>

      <LegalBlock title="만 14세 미만은 이용할 수 없어요">
        <p>보호자 동의를 받는 절차가 없어서, 만 14세 미만은 이용하지 말아 주세요.</p>
      </LegalBlock>

      {/* 2026-12-05 주인: "재미로 보는 것"이라는 말을 뺀다 — 사주카우의 관법으로 간단히 보는 것 (앱인토스판 Legal.tsx와 같은 글) */}
      <LegalBlock title="운세는 사주카우의 관법으로 간단히 보는 것이에요">
        <p>오늘의 운세는 만세력으로 계산한 사주를 사주카우의 관법(사주를 읽는 방법)으로 본 뒤, 그 결과를 AI가 간단히 글로 풀어 쓴 것이에요.</p>
        <p>건강, 돈, 법에 관한 판단의 근거로 쓰지 말아 주세요.</p>
      </LegalBlock>

      {/* 2026-12-07 주인 결정: 개인정보 보호법 제30조 기재 사항(보호책임자 또는 담당 부서 + 연락처). 이름 · 주소 대신 담당 이름으로 (앱인토스판 Legal.tsx와 같은 줄) */}
      <LegalBlock title="물어볼 곳">
        <p>개인정보 보호책임자: 사주카우 운영 담당</p>
        <p>
          개인정보에 관한 문의와 요청은 <ContactLink />에서 받아요.
        </p>
      </LegalBlock>

      <LegalBlock title="바뀌면">
        <p>이 방침이 바뀌면 이 화면에 새 시행일과 함께 올려요. 지금 글은 2026년 12월 2일부터 적용돼요.</p>
      </LegalBlock>
    </LegalPage>
  );
}
