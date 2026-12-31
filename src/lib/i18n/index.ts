import { de, type Messages } from "./de";
import type { Locale } from "./locale";

export type { Messages } from "./de";

const MESSAGES: Partial<Record<Locale, Messages>> = { de };

/** The UI text for a locale, German while it has none of its own. */
export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? de;
}
