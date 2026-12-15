"use client";

import { useRef, useState } from "react";
import { deleteAllAction } from "@/app/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { track } from "@/lib/analytics";

/** 두 번 누르기로 확인하는 버튼(로그아웃 SignOutButton)이 쓴다: 첫 누름 뒤 이 시간 안에 다시 눌러야 실행한다 */
export const CONFIRM_WINDOW_MS = 5000;

/**
 * "기록과 생년월일 모두 지우기" (docs/ANON_START.md 3절, B9).
 * 서버의 본인 행을 전부 지우고 계정까지 지운다 (deleteAllAction).
 * 명세 57 → 66: 확인은 두 번 누르기 · 5초 시계 대신 확인 창(ConfirmDialog) — 토스판 설정과 같은 창 · 같은 글귀.
 * 액션은 끝나면 늘 redirect한다: 지웠으면 오늘로, 못 지웠으면 설정으로(?error=delete — 설정 화면이 실패 문구를 보인다). 어느 쪽이든 창은 닫는다.
 */
export function ClearAllButton({ entryCount }: { entryCount: number }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  async function clear() {
    track("clear_all", { entries: entryCount });
    try {
      await deleteAllAction();
    } catch (e) {
      // redirect()는 약속을 던지며 끝난다 — 화면은 이미 옮겨 가는 중이다. 그 밖의 오류(연결 끊김 등)는 창 안에 실패 문구로
      const digest = (e as { digest?: unknown } | null)?.digest;
      if (!(typeof digest === "string" && digest.startsWith("NEXT_REDIRECT"))) throw e;
    }
    setOpen(false);
  }

  return (
    <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="tap text-left text-sm text-danger underline underline-offset-4">
        기록과 생년월일 모두 지우기
      </button>
      <ConfirmDialog
        open={open}
        title="기록과 생년월일을 모두 지울까요?"
        body="모든 기록과 생년월일이 지워지고 처음 상태로 돌아가요. 되돌릴 수 없어요."
        confirmLabel="모두 지우기"
        onConfirm={clear}
        onClose={() => setOpen(false)}
        returnTo={trigger}
      />
    </>
  );
}
