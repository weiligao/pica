import type { ComponentProps } from "react";
import { field } from "./styles";

/**
 * A dropdown as wide as its longest choice, on a phone as the page. With our own chevron: browsers place theirs
 * differently, some right at the border.
 */
export function Select(props: Omit<ComponentProps<"select">, "className">) {
  return (
    <span className="relative block w-fit max-w-full max-sm:w-full">
      <select {...props} className={`${field} cursor-pointer appearance-none pr-10`} />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 h-2.5 w-2.5 -translate-y-1/2 text-rock-600"
        fill="none"
        viewBox="4 4 16 16"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </span>
  );
}
