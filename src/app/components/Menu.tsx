import Link from "next/link";
import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { MENU, MENU_PATHS, type MenuPage } from "./menu-pages";
import { PhoneMenu } from "./PhoneMenu";

interface MenuProps {
  messages: Messages;
  current: MenuPage;
  /** Next to "Prüfen". */
  checkCount: ReactNode;
}

const nameOf = (page: MenuPage, messages: Messages) =>
  page === "home" ? messages.nav.home : messages[page === "retirement" ? "forecast" : page].title;

function MenuLink({
  page,
  messages,
  current,
  className,
  children,
}: Omit<MenuProps, "checkCount"> & { page: MenuPage; className: string; children: ReactNode }) {
  return (
    <Link
      href={localePath(messages.locale, MENU_PATHS[page])}
      // On Vercel, loading "/" ahead never ends (ARCHITECTURE "Languages").
      prefetch={page === "home" ? false : undefined}
      aria-current={page === current ? "page" : undefined}
      className={className}
    >
      {children}
    </Link>
  );
}

/** All pages in their groups: in one column next to the page, or in two over it on a phone. */
function MenuList({ messages, current, checkCount, isWide }: MenuProps & { isWide: boolean }) {
  return MENU.map(({ group, pages }) => (
    <div key={group} className="border-t border-rock-200 py-3 first:border-t-0 first:pt-0">
      {group && <p className="px-3 pb-1 font-bold text-rock-900">{messages.nav.groups[group]}</p>}
      <ul className={isWide ? "grid grid-cols-2 gap-x-2" : ""}>
        {pages.map((page) => (
          <li key={page}>
            <MenuLink
              page={page}
              messages={messages}
              current={current}
              className={`flex items-center justify-between gap-2 rounded-md px-3 text-sm text-rock-700 hover:bg-rock-100 hover:text-rock-900 aria-[current=page]:bg-glacier-100 aria-[current=page]:font-semibold aria-[current=page]:text-glacier-900 ${isWide ? "min-h-11" : "min-h-9"} ${!isWide && group ? "pl-6" : ""}`}
            >
              {nameOf(page, messages)}
              {page === "check" && checkCount}
            </MenuLink>
          </li>
        ))}
      </ul>
    </div>
  ));
}

/** Next to the page, where the window is wide enough. */
export function SideMenu(props: MenuProps) {
  return (
    <nav
      aria-label={props.messages.nav.label}
      className="hidden w-64 shrink-0 border-r border-rock-200 bg-surface lg:block"
    >
      <div className="sticky top-0 max-h-dvh overflow-y-auto px-3 py-4">
        <MenuList {...props} isWide={false} />
      </div>
    </nav>
  );
}

const ICONS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  check: "M4 12l5 5L20 6",
  accounts: "M3 9l9-5 9 5M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18",
  payments: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4",
} as const;
const BAR = ["home", "check", "accounts", "payments"] as const;

/** At the bottom of a narrower window: the pages used most, and a button for all. */
export function MenuBar(props: MenuProps) {
  const { messages, current, checkCount } = props;
  return (
    <nav
      aria-label={messages.nav.label}
      data-menu-bar
      className="fixed inset-x-0 bottom-0 z-30 border-t border-rock-200 bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {BAR.map((page) => (
          <li key={page}>
            <MenuLink
              page={page}
              messages={messages}
              current={current}
              className="relative flex h-16 flex-col items-center justify-center gap-0.5 text-xs text-rock-700 aria-[current=page]:font-bold aria-[current=page]:text-glacier-600"
            >
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-6"
              >
                <path d={ICONS[page]} />
              </svg>
              {nameOf(page, messages)}
              {page === "check" && <span className="absolute top-1 left-1/2 ml-1">{checkCount}</span>}
            </MenuLink>
          </li>
        ))}
        <li>
          <PhoneMenu label={messages.nav.menu}>
            <MenuList {...props} isWide />
          </PhoneMenu>
        </li>
      </ul>
    </nav>
  );
}
