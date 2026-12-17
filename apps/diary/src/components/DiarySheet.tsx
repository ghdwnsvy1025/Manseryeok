"use client";

import { useCallback, useEffect, useId, useRef } from "react";

/**
 * 명세 77 (2026-12-17 주인 "일기 쓰는 것을 더 강조하고싶어. 일기 버튼을 따로 만들고 그걸 눌렀을 때 팝업창을 크게 만들어서 거기에 쭉 쓰게 하고싶어.
 * 이모티콘과 감정을 넣어도 되고"): 쓰기 화면의 "일기 쓰기" 버튼이 여는 큰 창.
 *
 * - <dialog>.showModal(): 뒤 화면은 inert, 토스 뒤로 가기는 modal-back.ts가 'cancel'로 보낸다 → 내려가며 닫힌다(글은 그대로 남는다).
 * - 글은 EntryForm의 상태(value/onChange) — 창을 닫아도 사라지지 않고, 폼의 hidden "diary"로 함께 저장된다. 이 창 안의 textarea에는 name이 없다.
 * - 바깥(어두운 막)을 눌러도 닫히지 않는다 — 쓰다가 잘못 눌러 창이 사라지지 않게. 닫기는 "닫기" · "다 썼어요" · Esc · 뒤로 가기.
 * - 이모티콘 줄: 누르면 글의 커서 자리에 들어간다. 위에서 고른 마음은 머리 아래 띠지로 보인다(감정).
 * - 그날의 질문(명세 75)은 쓰기 칸 위 안내 한 줄 — 답은 안 써도 된다.
 * 모양은 디자이너(.diary-sheet*). 모션은 .sheet와 같은 결(올라옴 · 내려감), reduced-motion이면 움직임 없이.
 */

/** 감정(얼굴)과 하루(물건) — 시스템 이모티콘 글자라 그림 파일이 없다 */
export const DIARY_EMOJI: readonly { group: string; items: readonly string[] }[] = [
  { group: "마음", items: ["😊", "🥰", "😆", "😌", "🥲", "😢", "😭", "😤", "😡", "😴", "🤔", "😳"] },
  { group: "하루", items: ["☀️", "🌧️", "🌙", "☕", "🍚", "🍰", "🚶", "🏃", "📚", "💼", "🎵", "💐", "❤️", "✨"] },
];

const CLOSE_MS = 180;

interface Props {
  open: boolean;
  onClose: () => void;
  value: string;
  onChange: (next: string) => void;
  maxLength: number;
  /** 머리 제목 — "12월 17일 을축일의 일기" */
  title: string;
  /** 명세 75: 그날 일진의 질문(오늘 쓸 때만) */
  question?: { tag: string; text: string } | null;
  /** 위에서 고른 마음(띠지로만 보인다) */
  moods?: readonly string[];
  /** 이모티콘을 넣었을 때(이용 통계 — 어떤 글자인지는 보내지 않는다) */
  onEmoji?: () => void;
}

export function DiarySheet({ open, onClose, value, onChange, maxLength, title, question = null, moods = [], onEmoji }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const closing = useRef<number | null>(null);
  const titleId = useId();
  const count = [...value].length;

  const finish = useCallback(() => {
    const d = ref.current;
    if (closing.current !== null) window.clearTimeout(closing.current);
    closing.current = null;
    if (!d) return;
    d.removeAttribute("data-closing");
    if (d.open) d.close();
  }, []);

  /** 내려가는 모션 뒤 닫고, 폼에 알린다 */
  const close = useCallback(() => {
    const d = ref.current;
    if (!d || !d.open || closing.current !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      onClose();
      return;
    }
    d.setAttribute("data-closing", "");
    closing.current = window.setTimeout(() => {
      finish();
      onClose();
    }, CLOSE_MS);
  }, [finish, onClose]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      // <dialog>가 없는 구형 기기에서는 showModal이 없다 — 창 없이 폼에 남는다(쓰기 칸은 폼의 hidden으로 보내므로 잃는 것은 없다)
      if (typeof d.showModal !== "function") return onClose();
      try {
        d.showModal();
      } catch {
        return onClose();
      }
      // 커서는 글 맨 끝 — 이어 쓰기
      const t = area.current;
      if (t) {
        t.focus({ preventScroll: true });
        const end = t.value.length;
        t.setSelectionRange(end, end);
        t.scrollTop = t.scrollHeight;
      }
    } else if (!open && d.open) {
      finish();
    }
  }, [open, finish, onClose]);

  useEffect(
    () => () => {
      if (closing.current !== null) window.clearTimeout(closing.current);
    },
    [],
  );

  // 모양(명세 77 디자인): 키보드가 올라와도 이모티콘 줄 · "다 썼어요"가 키보드 위에 남게, 보이는 화면의 높이 · 위치를 CSS 변수로 넘긴다.
  // 토스 웹뷰(iOS)는 키보드가 올라와도 dvh가 줄지 않는다 — visualViewport만 안다. 없으면 CSS의 100dvh로 물러난다
  useEffect(() => {
    const d = ref.current;
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!open || !d || !vv) return;
    const sync = () => {
      d.style.setProperty("--diary-vh", `${Math.round(vv.height)}px`);
      d.style.setProperty("--diary-vtop", `${Math.round(vv.offsetTop)}px`);
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      d.style.removeProperty("--diary-vh");
      d.style.removeProperty("--diary-vtop");
    };
  }, [open]);

  /** 커서 자리에 이모티콘을 넣고 커서를 그 뒤로 */
  function insert(emoji: string) {
    const t = area.current;
    const start = t?.selectionStart ?? value.length;
    const end = t?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + emoji + value.slice(end);
    if ([...next].length > maxLength) return;
    onChange(next);
    onEmoji?.();
    const caret = start + emoji.length;
    window.requestAnimationFrame(() => {
      if (!t) return;
      t.focus({ preventScroll: true });
      t.setSelectionRange(caret, caret);
    });
  }

  return (
    <dialog
      ref={ref}
      className="diary-sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Esc · 토스 뒤로 가기: 바로 사라지지 않고 내려간다. 글은 폼에 남는다
        e.preventDefault();
        close();
      }}
    >
      {/* 어두운 막 — 눌러도 닫히지 않는다(모양만) */}
      <div className="diary-sheet__film" aria-hidden />
      <div className="diary-sheet__paper">
        <header className="diary-sheet__head">
          <h2 id={titleId} className="diary-sheet__title" tabIndex={-1}>
            {title}
          </h2>
          <button type="button" className="diary-sheet__close tap" onClick={close}>
            닫기
          </button>
        </header>

        {moods.length > 0 && (
          <ul className="diary-sheet__moods" aria-label="오늘의 마음">
            {moods.map((m) => (
              <li key={m} className="diary-sheet__mood">
                {m}
              </li>
            ))}
          </ul>
        )}

        {question && (
          <p className="diary-sheet__q">
            <span className="diary-sheet__q-tag">{question.tag}</span> <span className="diary-sheet__q-text">{question.text}</span>
          </p>
        )}

        <label htmlFor={`${titleId}-text`} className="sr-only">
          일기
        </label>
        <textarea
          id={`${titleId}-text`}
          ref={area}
          className="diary-sheet__text font-hand"
          value={value}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          placeholder="오늘 있었던 일, 떠오르는 대로 길게 써도 돼요"
        />

        <div className="diary-sheet__emoji" role="group" aria-label="이모티콘 넣기">
          {DIARY_EMOJI.map((g) => (
            <div key={g.group} className="diary-sheet__emoji-row">
              <span className="diary-sheet__emoji-group">{g.group}</span>
              {g.items.map((em) => (
                <button key={em} type="button" className="diary-sheet__emoji-btn" onClick={() => insert(em)} aria-label={`${em} 넣기`}>
                  {em}
                </button>
              ))}
            </div>
          ))}
        </div>

        <footer className="diary-sheet__foot">
          <span className="diary-sheet__count" aria-live="polite">
            {count.toLocaleString("ko-KR")}자
          </span>
          {/* 이 창 안에서 금색 면은 이것 하나(뒤 화면의 "저장하기"는 창이 덮고 있다) */}
          <button type="button" className="diary-sheet__done gold-plate" onClick={close}>
            다 썼어요
          </button>
        </footer>
      </div>
    </dialog>
  );
}
