// 앱인토스판 개인정보처리방침 · 이용약관. 틀(LegalPage · LegalBlock)은 apps/diary의 조각 그대로, 본문만 이 판의 사실에 맞게 다시 썼다.
// 웹판(apps/diary/src/app/privacy · terms)과 다른 점: Google 연결 · 손님 계정 · 웹 푸시 · PostHog · 유료 풀이 이야기가 없고, 토스가 주는 사용자 식별값이 있다.
// 코드가 실제로 하는 일만 적는다 — 아래가 바뀌면 이 글도 같이 고친다. (법률 검토를 받은 글이 아니다)
//   받는 것: 토스 식별값(apps/diary/src/lib/toss/identity.ts — authCode를 식별키로 바꿔 night_toss_users에 둔다. 이름 · 전화 · 이메일은 받지 않는다),
//            생년월일시 · 태어난 곳 · 성별 · 이름(PUT /api/toss/profile), 밤 기록(PUT /api/toss/entry: 행복도 · 있었던 일 · 기분 · 한 줄 · 내일의 나에게),
//            운세 "맞아요/아니에요"와 고른 이유(POST /api/toss/vote)
//   기기에 두는 것: 접속 토큰(src/api/client.ts), AI 안내를 봤다는 표시(src/toss/session.ts)
//   맡기는 곳: Supabase(저장), Vercel(서버), Anthropic(운세 글 — apps/diary/src/lib/fortune/v5.ts · recall.ts: 사주 계산 값과 기분 · 있었던 일에서 뽑은 한 줄.
//            생년월일 · 이름 · 한 줄 글은 보내지 않는다), 토스(미니앱을 띄우고 사용자를 확인), 글꼴 서버(index.html: Google Fonts · jsDelivr)
//   이용 통계: 지금은 보내지 않는다(src/shims/analytics.ts가 빈 대역). 붙이게 되면 "어디에 맡기나요"에 항목을 더한다
//   지우기: 설정의 "모두 지우기"(DELETE /api/toss/account). 토스에서 연결을 끊었을 때 지우는 창구는 아직 없다 — 그래서 적지 않았다
import type { ReactNode } from "react";
import Link from "next/link";
import { LegalBlock, LegalPage } from "@/components/LegalPage";

/** 시행일 — 출시일에 맞춰 고친다 */
export const LEGAL_EFFECTIVE = "2026년 12월 2일";

/** 문의처. 미니앱 밖으로 나가는 링크는 둘 수 없어 글자로만 적는다 (웹판 LegalPage의 ContactLink와 같은 채널) */
export const CONTACT_NAME = "카카오톡 채널 사주카우";
/** 채널 주소(글자로만 보인다). 비우면 그리지 않는다 */
export const CONTACT_ADDRESS = "pf.kakao.com/_WJJxiX";

/** 사업자 정보 — 주인이 채운다. 빈 칸은 그 줄을 그리지 않고, 전부 비어 있으면 묶음째 그리지 않는다 */
export const BUSINESS: { label: string; value: string }[] = [
  { label: "상호", value: "" },
  { label: "대표", value: "" },
  { label: "사업자등록번호", value: "" },
  { label: "주소", value: "" },
  { label: "전자우편", value: "" },
];

/** 눌리지 않는 문의처 글자 */
function Contact() {
  return (
    <span className="font-bold">
      {CONTACT_NAME}
      {CONTACT_ADDRESS ? ` (${CONTACT_ADDRESS})` : ""}
    </span>
  );
}

function BusinessBlock() {
  const rows = BUSINESS.filter((r) => r.value.trim());
  if (!rows.length) return null;
  return (
    <LegalBlock title="운영하는 곳">
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.label}>
            {r.label}: {r.value}
          </li>
        ))}
      </ul>
    </LegalBlock>
  );
}

const list = "flex list-disc flex-col gap-1 pl-5";
const Ul = ({ children }: { children: ReactNode }) => <ul className={list}>{children}</ul>;

export function Privacy() {
  return (
    <LegalPage title="개인정보처리방침" effective={LEGAL_EFFECTIVE}>
      <LegalBlock title="무엇을 받나요">
        <p>운세를 계산하고 기록을 보관하는 데 필요한 것만 받아요.</p>
        <Ul>
          <li>토스가 알려 주는 사용자 식별값: 다시 열었을 때 같은 기록을 찾는 데 써요</li>
          <li>태어난 날과 시각, 태어난 곳(도시), 성별</li>
          <li>이름(설정에서 적었을 때만)</li>
          <li>밤에 남기는 기록: 행복도, 오늘 있었던 일, 기분, 한 줄, 내일의 나에게 남기는 말</li>
          <li>운세 아래의 &quot;맞아요, 아니에요&quot; 답과, 아니에요를 눌렀을 때 고른 이유</li>
        </Ul>
        <p>가입 절차가 따로 없어요. 토스에서 이름, 전화번호, 이메일은 받지 않아요.</p>
        <p>이 기기에는 다시 열 때 쓰는 접속 정보와, AI 안내를 봤다는 표시만 남겨 둬요.</p>
      </LegalBlock>

      <LegalBlock title="일기에 적은 글은 밖으로 나가지 않아요">
        <p>&quot;한 줄&quot;과 &quot;내일의 나에게&quot;에 적은 글은 다른 사용자에게 보이지 않아요. 공개되는 화면도, 공유 기능도 없어요.</p>
        <p>이 글은 운세를 쓰는 AI에게 보내지 않아요.</p>
        <p>글은 내 기록으로만 읽고 쓸 수 있게 서버에서 막아 두었어요.</p>
      </LegalBlock>

      <LegalBlock title="어디에 쓰나요">
        <Ul>
          <li>토스 사용자 식별값: 같은 사람이 다시 열었을 때 같은 기록을 보여 주는 데</li>
          <li>태어난 날과 시각, 곳, 성별: 사주를 계산하고 오늘의 운세를 만드는 데</li>
          <li>기록: 나 탭의 달력과 통계를 보여 주고, 운세 옆에 지난 기록을 되비추는 데</li>
          <li>이름: 운세 글과 나 화면에서 부르는 데</li>
        </Ul>
        <p>광고를 보여 주거나 다른 곳에 팔지 않아요.</p>
      </LegalBlock>

      <LegalBlock title="누가 볼 수 있나요">
        <p>다른 사용자에게는 보이지 않아요. 기록은 본인만 읽고 쓸 수 있게 막아 두었어요.</p>
        <p>서비스를 운영하는 사주카우는 문제를 고치거나 합계 통계를 낼 때 저장된 자료에 접근할 수 있어요. 한 사람의 기록을 들여다보는 일은 문의에 답하거나 오류를 고칠 때로 한정해요.</p>
      </LegalBlock>

      <LegalBlock title="어디에 맡기나요">
        <p>서비스를 돌리는 데 아래 회사들의 서버를 써요. 일부는 한국 밖에 있어요.</p>
        <Ul>
          <li>토스(비바리퍼블리카): 이 미니앱을 토스 앱 안에 띄우고, 누가 열었는지 확인해 줘요</li>
          <li>Supabase: 기록과 생년월일을 저장해요</li>
          <li>Vercel: 기록을 주고받는 서버를 띄워요</li>
          <li>
            Anthropic(미국): 오늘의 운세 글을 써요. 사주 계산에서 나온 값과, 지난 기록의 기분이나 있었던 일에서 뽑은 한 줄이 가요. 태어난 날짜 자체, 이름, 한 줄에 적은 글은 보내지 않아요
          </li>
          <li>Google Fonts, jsDelivr: 화면에 쓰는 글꼴 파일을 내려받는 곳이에요. 기록이나 생년월일은 가지 않아요</li>
        </Ul>
      </LegalBlock>

      <LegalBlock title="얼마나 남아 있나요">
        <p>지우기 전까지 남아요. 오래 쓰지 않았다고 저절로 지우지는 않아요.</p>
      </LegalBlock>

      <LegalBlock title="지우고 싶으면">
        <p>기록 하나는 그 날의 고치기 화면에서 지울 수 있어요.</p>
        <p>나 탭의 설정 맨 아래 &quot;기록과 생년월일 모두 지우기&quot;를 누르면 기록, 생년월일, 계정이 모두 지워져요. 되돌릴 수 없어요. 지운 뒤에 다시 열면 처음부터 시작해요.</p>
        <p>
          직접 지우기 어렵거나 궁금한 것이 있으면 <Contact />로 말해 주세요.
        </p>
      </LegalBlock>

      <LegalBlock title="만 14세 미만은 이용할 수 없어요">
        <p>보호자 동의를 받는 절차가 없어서, 만 14세 미만은 이용하지 말아 주세요.</p>
      </LegalBlock>

      <LegalBlock title="운세는 AI가 쓴 글이고, 재미로 보는 것이에요">
        <p>오늘의 운세는 만세력으로 계산한 사주에 정해 둔 규칙을 적용한 뒤, 그 결과를 AI가 글로 풀어 쓴 것이에요.</p>
        <p>재미와 참고로 봐 주세요. 건강, 돈, 법에 관한 판단의 근거로 쓰지 말아 주세요.</p>
      </LegalBlock>

      <LegalBlock title="물어볼 곳">
        <p>
          개인정보에 관한 문의와 요청은 <Contact />에서 받아요.
        </p>
      </LegalBlock>

      <BusinessBlock />

      <LegalBlock title="바뀌면">
        <p>이 방침이 바뀌면 이 화면에 새 시행일과 함께 올려요. 지금 글은 {LEGAL_EFFECTIVE}부터 적용돼요.</p>
      </LegalBlock>
    </LegalPage>
  );
}

export function Terms() {
  return (
    <LegalPage title="이용약관" effective={LEGAL_EFFECTIVE}>
      <LegalBlock title="이 서비스는">
        <p>사주카우 일기는 태어난 날로 오늘의 운세를 보여 주고, 밤에 남긴 기록을 달력과 통계로 돌려주는 무료 서비스예요. 사주카우가 운영하고, 토스 앱 안에서 열려요.</p>
      </LegalBlock>

      <LegalBlock title="운세는 재미와 참고로 봐 주세요">
        <p>운세는 만세력 계산에 정해 둔 규칙을 적용하고, 그 결과를 AI가 글로 쓴 것이에요. 실제로 일어날 일을 알려 주는 것이 아니에요.</p>
        <p>건강, 돈, 법, 진로처럼 중요한 결정은 운세가 아니라 본인의 판단과 전문가의 도움으로 해 주세요. 운세를 믿고 내린 결정의 결과는 책임지지 못해요.</p>
      </LegalBlock>

      <LegalBlock title="계정과 기록">
        <p>가입 절차가 따로 없어요. 토스 앱에서 열면 토스가 알려 주는 사용자 식별값으로 기록을 보관하고, 다시 열면 같은 기록이 나와요.</p>
        <p>
          기록은 다른 사용자에게 보이지 않아요. 받는 정보와 맡기는 곳은{" "}
          <Link href="/privacy" className="tap underline underline-offset-4">
            개인정보처리방침
          </Link>
          에 적어 두었어요.
        </p>
        <p>만 14세 이상만 쓸 수 있어요.</p>
      </LegalBlock>

      <LegalBlock title="하지 말아 주세요">
        <Ul>
          <li>다른 사람의 생년월일을 허락 없이 넣는 일</li>
          <li>프로그램으로 계정을 여러 개 만들거나 운세를 대량으로 만드는 일</li>
          <li>서비스를 망가뜨리거나 다른 사람의 이용을 막는 일</li>
        </Ul>
        <p>이런 이용은 미리 알리지 않고 막을 수 있어요.</p>
      </LegalBlock>

      <LegalBlock title="바뀌거나 멈출 수 있어요">
        <p>화면과 기능은 미리 알리지 않고 바뀔 수 있어요. 하루에 만들 수 있는 운세 수를 넘거나 장애가 있으면, 그날 운세가 간단한 글로 나오거나 잠시 안 열릴 수 있어요.</p>
        <p>서비스를 끝내게 되면 적어도 30일 전에 이 앱에서 알리고, 그동안 기록을 볼 수 있게 할게요.</p>
      </LegalBlock>

      <LegalBlock title="그만 쓰려면">
        <p>언제든 설정 맨 아래 &quot;기록과 생년월일 모두 지우기&quot;로 모두 지우고 그만둘 수 있어요.</p>
      </LegalBlock>

      <LegalBlock title="물어볼 곳">
        <p>
          궁금한 것은 <Contact />로 말해 주세요.
        </p>
      </LegalBlock>

      <BusinessBlock />

      <LegalBlock title="바뀌면">
        <p>이 약관이 바뀌면 이 화면에 새 시행일과 함께 올려요. 지금 글은 {LEGAL_EFFECTIVE}부터 적용돼요.</p>
      </LegalBlock>
    </LegalPage>
  );
}
