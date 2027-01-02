import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { BackLink } from "./BackLink";

/**
 * "Zurück zu Pica" above the title of a page, where the logo link in the header band alone isn't an obvious way back,
 * or the page somebody came from, unless the link `isFixed`.
 */
export function BackToHomeLink({ messages, isFixed = false }: { messages: Messages; isFixed?: boolean }) {
  return (
    <BackLink href={localePath(messages.locale, "/")} isFixed={isFixed} className="mb-6">
      {messages.header.backToHome}
    </BackLink>
  );
}
