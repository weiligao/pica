import type { ReactNode } from "react";

/** A box with a title; a click on it shows what is inside. */
export function Disclosure({
  title,
  isOpen = false,
  children,
}: {
  title: string;
  /** From the start. */
  isOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={isOpen} className="rounded-md border border-rock-200 bg-surface">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium break-words text-rock-900 hover:bg-rock-100">
        {title}
      </summary>
      <div className="space-y-4 px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}
