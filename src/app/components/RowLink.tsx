import Link from "next/link";
import type { ReactNode } from "react";

/** A link to another page as a box of its own, with an arrow like that of `BackLink`. */
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group flex min-h-14 items-center justify-between gap-3 rounded-md border border-glacier-300 bg-surface px-4 py-3 font-medium text-glacier-900 hover:bg-rock-100"
    >
      {children}
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        className="h-4 w-4 shrink-0 text-glacier-600 transition-transform group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
