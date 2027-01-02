import { useEffect, useRef, useState } from "react";

/** How long a message stays at the window's edge, in milliseconds. Then it is only where it belongs. */
const FLOATING = 10_000;

/**
 * What came of a click. Always there, so that screen readers notice when its text changes. If its place is outside the
 * window, such as after a long list, it stays at the window's edge for a while: the page doesn't scroll, as people
 * would lose their place.
 */
export function Notice({ text, isError = false }: { text: string | null; isError?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [isSettled, setIsSettled] = useState(false);
  useEffect(() => {
    if (!text || !box.current) {
      return;
    }
    // Inside something that cuts off what is too long, it can't stay at the edge.
    const { top, bottom } = box.current.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) {
      box.current.scrollIntoView({ block: "nearest" });
    }
    const timer = setTimeout(() => setIsSettled(true), FLOATING);
    return () => {
      clearTimeout(timer);
      setIsSettled(false);
    };
  }, [text]);

  return (
    <div
      ref={box}
      // Above the menu at the bottom of a narrow window.
      className={`scroll-my-4 ${text && !isSettled ? "sticky top-4 bottom-20 z-50 lg:bottom-4" : ""}`}
      role={isError ? "alert" : "status"}
    >
      {text && (
        <p
          className={`rounded-md border bg-surface px-4 py-3 text-sm shadow-sm ${isError ? "border-alert text-alert" : "border-good text-good"}`}
        >
          {text}
        </p>
      )}
    </div>
  );
}
