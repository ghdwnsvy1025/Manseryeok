import type { Metadata } from "next";
import Link from "next/link";
import { CornerClose } from "@/components/CornerButton";
import { ContactLink, LegalBlock, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "이용약관, 사주카우 일기" };

/** 이용약관 (2026-12-02). 무료 서비스의 짧은 약속 — 유료 풀이는 사주카우(sajucow.com)의 약관을 따른다 */
export default function TermsPage() {
  return (
    <LegalPage title="이용약관" effective="2026년 12월 2일" corner={<CornerClose to="back" />}>
      <LegalBlock title="이 서비스는">
        <p>사주카우 일기는 태어난 날로 오늘의 운세를 보여 주고, 밤에 남긴 기록을 달력과 통계로 돌려주는 무료 서비스예요. 사주카우가 운영해요.</p>
      </LegalBlock>

      <LegalBlock title="운세는 사주카우의 관법으로 간단히 보는 것이에요">
        <p>운세는 만세력으로 계산한 사주를 사주카우의 관법으로 보고, 그 결과를 AI가 간단히 글로 풀어 쓴 것이에요. 실제로 일어날 일을 알려 주는 것이 아니에요.</p>
        <p>건강, 돈, 법, 진로처럼 중요한 결정은 운세가 아니라 본인의 판단과 전문가의 도움으로 해 주세요. 운세를 믿고 내린 결정의 결과는 책임지지 못해요.</p>
      </LegalBlock>

      <LegalBlock title="계정과 기록">
        <p>가입 없이 시작하면 기록이 이 기기에 묶여요. 브라우저 자료를 지우거나 기기를 바꾸면 기록을 다시 열 수 없어요. 오래 남기려면 설정에서 Google로 연결해 주세요.</p>
        <p>기록은 본인만 볼 수 있어요. 받는 정보와 맡기는 곳은 <Link href="/privacy" className="tap underline underline-offset-4">개인정보처리방침</Link>에 적어 두었어요.</p>
        <p>만 14세 이상만 쓸 수 있어요.</p>
      </LegalBlock>

      <LegalBlock title="하지 말아 주세요">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>다른 사람의 생년월일을 허락 없이 넣는 일</li>
          <li>프로그램으로 계정을 여러 개 만들거나 운세를 대량으로 만드는 일</li>
          <li>서비스를 망가뜨리거나 다른 사람의 이용을 막는 일</li>
        </ul>
        <p>이런 이용은 미리 알리지 않고 막을 수 있어요.</p>
      </LegalBlock>

      <LegalBlock title="바뀌거나 멈출 수 있어요">
        <p>화면과 기능은 미리 알리지 않고 바뀔 수 있어요. 하루에 만들 수 있는 운세 수를 넘거나 장애가 있으면, 그날 운세가 간단한 글로 나오거나 잠시 안 열릴 수 있어요.</p>
        <p>서비스를 끝내게 되면 적어도 30일 전에 이 앱에서 알리고, 그동안 기록을 볼 수 있게 할게요.</p>
      </LegalBlock>

      <LegalBlock title="유료 풀이는 따로예요">
        <p>이 앱 안의 &quot;내 사주 전체 풀이&quot;는 사주카우(sajucow.com)로 넘어가서 받는 다른 상품이에요. 값과 환불은 그쪽 안내를 따라요.</p>
      </LegalBlock>

      <LegalBlock title="그만 쓰려면">
        <p>언제든 설정 맨 아래 &quot;기록과 생년월일 모두 지우기&quot;로 모두 지우고 그만둘 수 있어요.</p>
      </LegalBlock>

      <LegalBlock title="물어볼 곳">
        <p>
          궁금한 것은 <ContactLink />로 말해 주세요.
        </p>
      </LegalBlock>

      <LegalBlock title="바뀌면">
        <p>이 약관이 바뀌면 이 화면에 새 시행일과 함께 올려요. 지금 글은 2026년 12월 2일부터 적용돼요.</p>
      </LegalBlock>
    </LegalPage>
  );
}
