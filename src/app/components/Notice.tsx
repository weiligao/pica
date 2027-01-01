import { useEffect, useRef } from "react";

/**
 * What came of a click. Always there, so that screen readers notice when its text changes. Scrolls into view, as it can
 * appear below the window's edge.
 */
export function Notice({ text, isError = false }: { text: string | null; isError?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (text) {
      box.current?.scrollIntoView({ block: "nearest" });
    }
  }, [text]);

  return (
    <div ref={box} className="scroll-my-4" role={isError ? "alert" : "status"}>
      {text && (
        <p
          className={`rounded-md border bg-surface px-4 py-3 text-sm ${isError ? "border-alert text-alert" : "border-glacier-300 text-glacier-900"}`}
        >
          {text}
        </p>
      )}
    </div>
  );
}
