"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** The button that opens the whole menu above the bar. The browser closes it on Escape and on a click elsewhere. */
export function PhoneMenu({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A link closes it too, also one to the page that is open already.
  useEffect(() => {
    const element = menu.current;
    const close = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("a")) {
        element?.hidePopover();
      }
    };
    element?.addEventListener("click", close);
    return () => element?.removeEventListener("click", close);
  }, []);
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-expanded={isOpen}
        className="flex h-16 w-full cursor-pointer flex-col items-center justify-center gap-0.5 text-xs text-rock-700 aria-expanded:font-bold aria-expanded:text-glacier-600"
      >
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          className="size-6"
        >
          <path d={isOpen ? "M6 6l12 12M18 6L6 18" : "M4 6h16M4 12h16M4 18h16"} />
        </svg>
        {label}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onToggle={(event) => setIsOpen(event.newState === "open")}
        className="fixed inset-x-0 top-auto bottom-[calc(4rem+env(safe-area-inset-bottom))] m-0 max-h-[calc(100dvh-5rem)] w-full max-w-none overflow-y-auto border-t border-rock-200 bg-surface px-4 pt-4 pb-1 text-rock-900 shadow-lg backdrop:bg-black/30"
      >
        <div className="mx-auto max-w-lg">{children}</div>
      </div>
    </>
  );
}
