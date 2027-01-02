import type { ComponentProps } from "react";
import { ChevronDown } from "./ChevronDown";
import { field } from "./styles";

/**
 * A dropdown as wide as its longest choice, on a phone as the page. With our own chevron: browsers place theirs
 * differently, some right at the border.
 */
export function Select(props: Omit<ComponentProps<"select">, "className">) {
  return (
    <span className="relative block w-fit max-w-full max-sm:w-full">
      <select {...props} className={`${field} cursor-pointer appearance-none pr-10`} />
      <ChevronDown className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-rock-600" />
    </span>
  );
}
