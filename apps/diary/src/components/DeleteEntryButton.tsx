"use client";
// 기록 고치기 모드의 "이 기록 지우기" (명세 57 → 66: 두 번 누르기 · 5초 시계 대신 확인 창 — 토스판 shims/delete-entry-button.tsx의 일을 이 조각이 맡고, 그 대역은 지웠다).
// 지우는 일은 deleteEntryAction(@/app/actions — 웹은 서버 액션, 토스판은 그 자리의 대역). 지운 뒤 나 탭으로 옮기는 것도 액션이 한다.
import { useRef, useState } from "react";
import { deleteEntryAction } from "@/app/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { track } from "@/lib/analytics";

/** Next의 redirect()가 클라이언트에서 부른 서버 액션의 약속을 끝내는 방식 — 화면은 이미 옮겨 가는 중이다 */
const isRedirect = (e: unknown): boolean => typeof (e as { digest?: unknown } | null)?.digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_REDIRECT");

export function DeleteEntryButton({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  async function remove() {
    const form = new FormData();
    form.set("date", date);
    try {
      await deleteEntryAction(form);
    } catch (e) {
      // 토스판 대역은 지우지 못하면 던진다 → 창 안에 실패 문구
      if (!isRedirect(e)) throw e;
      // 웹: 지웠고 나 탭으로 옮겨 가는 중
      track("diary_delete");
      return;
    }
    // 던지지 않고 돌아왔다. 웹 액션은 지우지 못했을 때만 이렇게 돌아온다(지우면 redirect) — 아직 쓰기 화면 주소면 실패로 본다.
    // 토스판 대역은 지운 뒤 스스로 나 탭으로 옮기고 돌아온다(그 판의 주소는 해시라 경로가 /write가 아니다)
    if (window.location.pathname.startsWith("/write")) throw new Error("기록 지우기 실패");
    track("diary_delete");
  }

  return (
    <div className="mt-4 text-center">
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="tap text-[14px] text-muted underline underline-offset-4">
        이 기록 지우기
      </button>
      <ConfirmDialog
        open={open}
        title="이 날의 기록을 지울까요?"
        body="행복도, 기분, 있었던 일, 적은 글이 함께 지워져요. 되돌릴 수 없어요."
        confirmLabel="지우기"
        onConfirm={remove}
        onClose={() => setOpen(false)}
        returnTo={trigger}
      />
    </div>
  );
}
