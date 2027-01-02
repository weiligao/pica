import Link from "next/link";
import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { BrandHeader } from "./BrandHeader";
import { Explained } from "./Explained";
import { ScrollToTop } from "./ScrollToTop";
import { SignedOutElsewhere } from "./SignedOutElsewhere";

const PAGES = [
  ["home", "/"],
  ["accounts", "/accounts"],
  ["payments", "/payments"],
  ["documents", "/documents"],
] as const;

/** The frame of Pica's own pages: header, menu for who is signed in, and title. */
export function AppPage({
  messages,
  title,
  note,
  badge,
  current,
  above,
  children,
}: {
  messages: Messages;
  title: string;
  /** Explains the page; a click on the title shows it. */
  note?: string;
  /** Next to the title, such as a status. */
  badge?: ReactNode;
  /** The part of the menu or header a page belongs to. Left out before signing in, when there is no menu. */
  current?: (typeof PAGES)[number][0] | "settings" | "profile";
  /** Above the title, such as a way back. */
  above?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <BrandHeader messages={messages} personal={current && { current }} />
      {current && <SignedOutElsewhere loginPath={localePath(messages.locale, "/login")} />}
      {current && (
        <nav aria-label={messages.nav.label} className="border-b border-rock-200 bg-surface">
          <ul className="mx-auto flex max-w-7xl flex-wrap gap-x-6 px-4">
            {PAGES.map(([page, path]) => (
              <li key={page}>
                <Link
                  href={localePath(messages.locale, path)}
                  // On Vercel, loading "/" ahead never ends (ARCHITECTURE "Languages").
                  prefetch={path === "/" ? false : undefined}
                  aria-current={page === current ? "page" : undefined}
                  className="inline-flex min-h-11 items-center border-b-2 border-transparent text-sm text-rock-700 hover:text-rock-900 aria-[current=page]:border-accent aria-[current=page]:font-semibold aria-[current=page]:text-rock-900"
                >
                  {messages.nav[page]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <main id="main-content" className={`mx-auto w-full flex-1 px-4 py-10 ${current ? "max-w-3xl" : "max-w-xl"}`}>
        {above}
        <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 text-2xl font-bold break-words text-rock-900">
            {note ? (
              <Explained title={title} closeLabel={messages.common.close}>
                <p>{note}</p>
              </Explained>
            ) : (
              title
            )}
          </h1>
          {badge}
        </div>
        {children}
      </main>
      <ScrollToTop label={messages.common.scrollToTop} />
    </>
  );
}
