import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { LogoMark } from "./LogoMark";

const BRAND_CLASS =
  "inline-flex items-center gap-2 text-2xl font-bold leading-none tracking-tight sm:gap-3 sm:text-[1.75rem]";

/**
 * Night-blue band at the top of every page. On the home page the name is the h1, elsewhere it links home. Text on it
 * uses white and night-muted, both above AA contrast.
 */
export function BrandHeader({ messages, isHome = false }: { messages: Messages; isHome?: boolean }) {
  return (
    <header className="bg-night text-white">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:py-5">
        {isHome ? (
          <h1 className={BRAND_CLASS}>
            <LogoMark className="h-9 w-9" />
            Pica
          </h1>
        ) : (
          // The accessible name starts with the visible text (WCAG 2.5.3) and says where it leads.
          <Link
            href={localePath(messages.locale, "/")}
            aria-label={messages.header.homeLinkLabel}
            className={`${BRAND_CLASS} rounded text-white underline-offset-4 hover:underline focus-visible:outline-white`}
          >
            <LogoMark className="h-9 w-9" />
            Pica
          </Link>
        )}
        <p className="mt-2 max-w-[90ch] text-sm text-night-muted">{messages.header.tagline}</p>
      </div>
    </header>
  );
}
