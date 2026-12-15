"use client";
// 지우기 확인 창 (명세 57 → 66: 토스판 screens/ConfirmDialog.tsx에서 옮겨 왔다 — 웹과 토스가 같은 창을 쓴다).
// 쓰기의 "이 기록 지우기"(DeleteEntryButton)와 설정의 "기록과 생년월일 모두 지우기"(웹 ClearAllButton · 토스 screens/Settings.tsx)가 같이 쓴다. 두 번 누르기 · 5초 시계는 없다.
// 틀은 새벽 물음 창(NightCarryDialog)과 같은 한지 카드 한 장(.night-ask — 가운데, 뒤는 먹빛 막, 열림 220ms 한 번). 금색 면은 없다: 지우기는 위험 색 테 + 글자.
// <dialog>.showModal(): 뒤 화면은 잠기고 포커스는 창 안에 갇힌다. 열리면 "그대로 두기"에 포커스,
// Esc · 바깥(막) 누르기 · "그대로 두기" · 오른쪽 위 X(명세 58 — "그대로 두기"와 같은 일)로 닫히고, 닫히면 누른 버튼(returnTo)으로 포커스가 돌아간다. 지우는 동안에는 닫히지 않는다.
import { useEffect, useId, useRef, useState, type RefObject } from "react";

// 2026-12-07 점검: <dialog>를 모르는 구형 웹뷰(iOS 15.4 전)에서는 d.open이 없어 창이 한번 열리면 닫히지 않았다 — open 속성으로도 본다
/** 창이 열려 있는가 (<dialog>가 없는 기기는 open 속성으로) */
export function dialogOpen(d: HTMLDialogElement): boolean {
  return typeof d.open === "boolean" ? d.open : d.hasAttribute("open");
}
/** 창을 닫는다 (<dialog>가 없는 기기는 open 속성을 뗀다) */
export function closeDialog(d: HTMLDialogElement): void {
  if (typeof d.close === "function") d.close();
  else d.removeAttribute("open");
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
  returnTo,
}: {
  open: boolean;
  title: string;
  body: string;
  /** "지우기" · "모두 지우기" */
  confirmLabel: string;
  /** 지우는 일. 던지면 창 안에 실패 문구를 보인다. 끝난 뒤의 화면 이동은 이 함수가 한다 */
  onConfirm: () => Promise<void>;
  onClose: () => void;
  /** 닫힌 뒤 포커스가 돌아갈 버튼 */
  returnTo?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !dialogOpen(d)) {
      setFailed(false);
      // 같은 화면에 남은 채 다시 열릴 수 있다(웹 설정: 지우기에 실패하면 같은 화면으로 돌아온다)
      setBusy(false);
      try {
        d.showModal();
      } catch {
        // <dialog>가 없는 구형 기기: 막 없이라도 창은 보이게
        d.setAttribute("open", "");
      }
      keep.current?.focus({ preventScroll: true });
    } else if (!open && dialogOpen(d)) {
      closeDialog(d);
      const back = returnTo?.current;
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    }
  }, [open, returnTo]);

  const dismiss = () => {
    if (!busy) onClose();
  };

  async function confirm() {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    try {
      await onConfirm();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <dialog
      ref={ref}
      className="night-ask popup"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        // 창 바깥(막)을 눌렀을 때만 — 카드 안을 누른 것은 카드가 받는다
        if (e.target === ref.current) dismiss();
      }}
    >
      <div className="night-ask__card card-frame card-light card-paper">
        <h2 id={titleId} className="popup__title">
          {title}
        </h2>
        <p id={bodyId} className="popup__body">
          {body}
        </p>
        {failed && (
          <p role="alert" className="popup__fail">
            지우지 못했어요. 잠시 뒤 다시 눌러 주세요.
          </p>
        )}
        <div className="popup__actions">
          <button ref={keep} type="button" className="popup__btn" onClick={dismiss} disabled={busy}>
            그대로 두기
          </button>
          <button type="button" className="popup__btn popup__btn--danger" onClick={confirm} disabled={busy} aria-live="polite">
            {busy ? "지우는 중…" : confirmLabel}
          </button>
        </div>
        {/* 명세 58: 모든 창에 닫기(X) — "그대로 두기"와 같다. 지우는 동안에는 눌리지 않는다 */}
        <button type="button" className="popup__x" aria-label="닫기" onClick={dismiss} disabled={busy}>
          <span aria-hidden className="nav-icon" data-icon="close" />
        </button>
      </div>
    </dialog>
  );
}
