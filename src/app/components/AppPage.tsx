import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { BrandHeader } from "./BrandHeader";
import { Explained } from "./Explained";
import { BackLink } from "./BackLink";
import { MenuBar, SideMenu } from "./Menu";
import type { MenuPage } from "./menu-pages";
import { ScrollToTop } from "./ScrollToTop";
import { SignedOutElsewhere } from "./SignedOutElsewhere";

/** The frame of Pica's own pages: header, menu for who is signed in, and title. */
export function AppPage({
  messages,
  title,
  note,
  badge,
  current,
  checkCount,
  above,
  children,
}: {
  messages: Messages;
  title: string;
  /** Explains the page; a click on the title shows it. */
  note?: string;
  /** Next to the title, such as a status. */
  badge?: ReactNode;
  /** The page in the menu that this one is or belongs to. Left out before signing in, when there is no menu. */
  current?: MenuPage;
  /** Next to "Prüfen" in the menu. */
  checkCount?: ReactNode;
  /** Above the title, for a page that isn't in the menu: the way back. */
  above?: ReactNode;
  children: ReactNode;
}) {
  const main = (
    <main
      id="main-content"
      className={`mx-auto w-full min-w-0 flex-1 px-4 py-10 ${current ? "max-w-3xl lg:mx-0 lg:px-10" : "max-w-xl"}`}
    >
      {above ?? (current && <BackLink className="mb-4 min-h-6" />)}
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
  );
  if (!current) {
    return (
      <>
        <BrandHeader messages={messages} />
        {main}
      </>
    );
  }
  const menu = { messages, current, checkCount };
  return (
    <>
      <BrandHeader messages={messages} hasTagline={false} />
      <SignedOutElsewhere loginPath={localePath(messages.locale, "/login")} />
      <div className="flex flex-1">
        <SideMenu {...menu} />
        {main}
      </div>
      <MenuBar {...menu} />
      <ScrollToTop label={messages.common.scrollToTop} />
    </>
  );
}
