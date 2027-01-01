"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { finalDangerButton, heading, secondaryButton } from "./styles";

export interface Question {
  title: string;
  text: string;
  /** What the button that goes ahead says. */
  action: string;
}

/**
 * Asks before something that can't simply be taken back. The browser's own modal dialog element keeps the focus inside,
 * closes on Escape and gives the focus back.
 */
export function Confirm({
  question,
  cancelLabel,
  onConfirm,
  trigger,
}: {
  question: Question;
  cancelLabel: string;
  onConfirm: () => void;
  /** The button that asks. */
  trigger: (ask: () => void) => ReactNode;
}) {
  const [isAsking, setIsAsking] = useState(false);
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (isAsking) {
      dialog.current?.showModal();
    }
  }, [isAsking]);
  const close = () => dialog.current?.close();
  return (
    <>
      {trigger(() => {
        setIsAsking(true);
      })}
      <dialog
        ref={dialog}
        // Also after Escape.
        onClose={() => {
          setIsAsking(false);
        }}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        className="m-auto w-full max-w-[min(28rem,calc(100vw-2rem))] rounded-md border border-rock-200 bg-surface p-5 text-left whitespace-normal shadow-lg backdrop:bg-night/60"
      >
        <h2 id={`${id}-title`} className={`${heading} break-words`}>
          {question.title}
        </h2>
        <p id={`${id}-text`} className="mt-2 text-sm font-normal break-words text-rock-800">
          {question.text}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" className={secondaryButton} onClick={close}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={finalDangerButton}
            onClick={() => {
              close();
              onConfirm();
            }}
          >
            {question.action}
          </button>
        </div>
      </dialog>
    </>
  );
}
