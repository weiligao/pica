"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * A title whose explanation opens on a click (a toggletip): with a tap or Enter too, never on
 * hover or focus, so mouse, touch, keyboard and screen readers get the same. The note is a small
 * dialog with a close button. Escape, the close button, a click outside or focus leaving it
 * closes it. It is a manual popover, so it sits in the top layer and nothing clips it; it opens
 * below the title, or above it when the window has no room below. Copied from Gipfelfenster's
 * `Tooltip`.
 */
export function Explained({
  title,
  titleId,
  closeLabel,
  children,
}: {
  title: string;
  /** For the field the title belongs to, as its `aria-labelledby`. */
  titleId?: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  function place() {
    const anchor = button.current;
    const element = tip.current;
    if (!anchor || !element) {
      return;
    }
    const rect = anchor.getBoundingClientRect();
    // Below the button, or above it when the window has no room below but more above; always inside the window.
    const height = element.offsetHeight;
    const above = rect.bottom + 4 + height > window.innerHeight - 8 && rect.top > window.innerHeight - rect.bottom;
    const top = above ? rect.top - 4 - height : rect.bottom + 4;
    element.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
    element.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - element.offsetWidth - 8))}px`;
  }

  function open() {
    setShown(true);
    tip.current?.showPopover();
  }

  // Also when its content changes.
  useLayoutEffect(() => {
    if (shown) {
      place();
    }
  });

  function hide() {
    setShown(false);
    tip.current?.hidePopover();
  }

  /** Close and give focus back to the button. */
  function dismiss() {
    hide();
    button.current?.focus();
  }

  // While it is open: Escape, a click outside and focus leaving the button and the note close it.
  useEffect(() => {
    if (!shown) {
      return;
    }
    const inside = (target: EventTarget | null) =>
      target instanceof Node && [button.current, tip.current].some((element) => element?.contains(target));
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss();
      }
    };
    const outside = (event: Event) => {
      if (!inside(event.target)) {
        hide();
      }
    };
    document.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  });

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={shown}
        aria-controls={id}
        onClick={shown ? hide : open}
        className="inline-block min-h-6 max-w-full cursor-pointer text-left break-words underline decoration-rock-400 decoration-dotted underline-offset-4"
      >
        <span id={titleId}>{title}</span>
      </button>
      <div
        ref={tip}
        id={id}
        popover="manual"
        role="dialog"
        aria-label={title}
        className="fixed m-0 max-h-[calc(100dvh-1rem)] max-w-sm space-y-2 overflow-y-auto rounded-md border border-rock-200 bg-surface px-3 py-2 text-left text-sm font-normal whitespace-normal text-rock-800 shadow-lg"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label={closeLabel}
          className="float-right -mt-1 -mr-2 ml-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded text-rock-500 hover:bg-rock-100 hover:text-rock-800"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
        {/* Not while it is closed, so that it isn't part of the heading it stands in. */}
        {shown && children}
      </div>
    </>
  );
}
