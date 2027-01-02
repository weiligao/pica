"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { isDetail, pageName } from "@/lib/way-back";
import { useMessages } from "./LocaleProvider";

/** Browsers from before 2026 may not have it; there, the link always leads to `href`. */
const tabPages = () => (window as { navigation?: Navigation }).navigation;

const subscribe = (onChange: () => void) => {
  tabPages()?.addEventListener("currententrychange", onChange);
  return () => tabPages()?.removeEventListener("currententrychange", onChange);
};

/** The path of the page somebody came from in this tab, if it was one of this site. */
function origin(pathname: string): string | null {
  const navigation = tabPages();
  const current = navigation?.currentEntry;
  if (!navigation || !current) {
    return null;
  }
  const pathOf = (entry: NavigationHistoryEntry | undefined) => (entry?.url ? new URL(entry.url).pathname : null);
  // While a page is first drawn, the browser may still be at the one before.
  return pathOf(current) === pathname ? pathOf(navigation.entries()[current.index - 1]) : pathOf(current);
}

/**
 * A way back above a page's title, with a left arrow: to the page somebody came from, as they left it. If that isn't
 * known, as after opening a bookmark, or the link `isFixed`, to `href`, which `children` names.
 * A page of the menu has no such place: without `href`, there is a way back only to a single account, statement,
 * document or property.
 */
export function BackLink({
  href,
  isFixed = false,
  className = "",
  children,
}: {
  href?: string;
  /** For a page that can follow one that is gone. */
  isFixed?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const messages = useMessages();
  const pathname = usePathname();
  const from = useSyncExternalStore(
    subscribe,
    () => origin(pathname),
    () => null,
  );
  const name = from === null || from === href || isFixed ? null : pageName(from, messages);
  if (href === undefined && (from === null || !isDetail(from))) {
    return null;
  }
  const isBack = from === href || name !== null;
  return (
    <Link
      href={(name === null ? href : from) ?? "/"}
      prefetch={false}
      // Not called for a click that opens a new tab.
      onNavigate={(event) => {
        if (isBack) {
          event.preventDefault();
          window.history.back();
        }
      }}
      className={`group inline-flex items-center gap-1.5 text-sm font-medium text-glacier-600 underline-offset-4 hover:underline ${className}`}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5 group-focus-visible:-translate-x-0.5"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5M11 18l-6-6 6-6" />
      </svg>
      {name ?? children}
    </Link>
  );
}
