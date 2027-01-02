"use client";

import { useEffect, useState } from "react";

/**
 * A round button in the bottom right corner of a phone's screen that scrolls back to the top, like Gipfelfenster's: shown
 * once the page is scrolled down a little, smooth unless the user prefers reduced motion.
 */
export function ScrollToTop({ label }: { label: string }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > 300);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!shown) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        })
      }
      aria-label={label}
      // High enough for a menu bar below it.
      className="fixed right-4 bottom-20 z-40 cursor-pointer rounded-full bg-accent p-3 text-white shadow-md hover:bg-accent-strong sm:hidden"
    >
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
      </svg>
    </button>
  );
}
