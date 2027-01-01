import Link from "next/link";
import type { ReactNode } from "react";

/** A link to another page as a box of its own, with an arrow. */
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-14 items-center justify-between gap-3 rounded-md border border-glacier-300 bg-surface px-4 py-3 font-medium text-glacier-900 hover:bg-rock-100"
    >
      {children}
      <span aria-hidden="true">→</span>
    </Link>
  );
}
