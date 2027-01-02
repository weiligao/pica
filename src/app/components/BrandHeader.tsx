import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { LogoMark } from "./LogoMark";

const BRAND_CLASS =
  "inline-flex items-center gap-2 text-2xl font-bold leading-none tracking-tight sm:gap-3 sm:text-[1.75rem]";

/** What isn't about the finances, and so isn't in the menu. */
const PERSONAL_PAGES = [
  [
    "settings",
    <>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M4.9 19.1l2.2-2.2M16.9 7.1l2.2-2.2" />
    </>,
  ],
  [
    "profile",
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" />
    </>,
  ],
] as const;

/**
 * Night-blue band at the top of every page. The name links home. Text on it
 * uses white and night-muted, both above AA contrast.
 */
export function BrandHeader({
  messages,
  personal,
}: {
  messages: Messages;
  /** The links to the settings and the profile, only for who is signed in, with the current page. */
  personal?: { current: string } | undefined;
}) {
  return (
    <header className="bg-night text-white">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:py-5">
        <div className="flex items-center justify-between gap-3">
          {/* The accessible name starts with the visible text (WCAG 2.5.3) and says where it leads. */}
          <Link
            href={localePath(messages.locale, "/")}
            // On Vercel, loading "/" ahead never ends (ARCHITECTURE "Languages").
            prefetch={false}
            aria-label={messages.header.homeLinkLabel}
            className={`${BRAND_CLASS} rounded text-white underline-offset-4 hover:underline focus-visible:outline-white`}
          >
            <LogoMark className="h-9 w-9" />
            Pica
          </Link>
          {personal && (
            <div className="flex flex-wrap justify-end gap-x-4">
              {PERSONAL_PAGES.map(([page, icon]) => (
                <Link
                  key={page}
                  href={localePath(messages.locale, `/${page}`)}
                  aria-current={page === personal.current ? "page" : undefined}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded text-sm text-white underline-offset-4 hover:underline focus-visible:outline-white aria-[current=page]:font-semibold aria-[current=page]:underline"
                >
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    className="size-4 shrink-0"
                  >
                    {icon}
                  </svg>
                  {messages.nav[page]}
                </Link>
              ))}
            </div>
          )}
        </div>
        <p className="mt-2 max-w-[90ch] text-sm text-night-muted">{messages.header.tagline}</p>
      </div>
    </header>
  );
}
