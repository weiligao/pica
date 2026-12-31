import { de, type Messages } from "./de";
import type { Locale } from "./locale";

export type { Messages } from "./de";

const MESSAGES: Partial<Record<Locale, Messages>> = { de };

/** The UI text for a locale, German while it has none of its own. */
export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? de;
}

/** Fills in a text's placeholders: `fill("Hallo {name}", { name })`. */
export const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (placeholder, key: string) => values[key] ?? placeholder);

export const formatDateTime = (date: Date, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.DateTimeFormat(intlLocale, { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Zurich" }).format(
    date,
  );

export const formatDate = (date: Date, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.DateTimeFormat(intlLocale, { dateStyle: "long", timeZone: "Europe/Zurich" }).format(date);
