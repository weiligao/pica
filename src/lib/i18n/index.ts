import { de } from "./de";
import { en, type Messages } from "./en";
import type { Locale } from "./locale";
import { zh } from "./zh";

export type { Messages } from "./en";

const MESSAGES: Record<Locale, Messages> = { en, zh, de };

/** The UI text in a language. */
export const getMessages = (locale: Locale): Messages => MESSAGES[locale];

/** Fills in a text's placeholders: `fill("Hello {name}", { name })`. */
export const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (placeholder, key: string) => values[key] ?? placeholder);

const SWISS = "Europe/Zurich";

export const formatDate = (date: Date, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.DateTimeFormat(intlLocale, { dateStyle: "long", timeZone: SWISS }).format(date);

export const formatTime = (date: Date, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short", timeZone: SWISS }).format(date);

/** Only the time, where the day is known. */
export const formatClock = (date: Date, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.DateTimeFormat(intlLocale, { timeStyle: "short", timeZone: SWISS }).format(date);

/** Days as the database has them, such as "2026-11-30". */
export const formatDay = (day: string, messages: Pick<Messages, "intlLocale">) => formatDate(new Date(day), messages);

/** A month such as "2026-11". */
export const formatMonth = (month: string, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.DateTimeFormat(intlLocale, { month: "long", year: "numeric", timeZone: SWISS }).format(
    new Date(`${month}-01`),
  );

/** Its first letter, where space is short. */
export const formatMonthLetter = (month: string, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.DateTimeFormat(intlLocale, { month: "narrow", timeZone: SWISS }).format(new Date(`${month}-01`));

export const formatPeriod = (
  { firstDay, lastDay }: { firstDay: string; lastDay: string },
  { intlLocale }: Pick<Messages, "intlLocale">,
) =>
  new Intl.DateTimeFormat(intlLocale, { dateStyle: "long", timeZone: SWISS })
    .formatRange(new Date(firstDay), new Date(lastDay))
    // Node writes narrow spaces here and browsers normal ones, which React would report as a difference.
    .replace(/[\u2009\u202f]/g, " ");

/** Units and prices, with the decimals the document printed. */
export const formatFigure = (figure: string, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: figure.split(".")[1]?.length ?? 0,
    maximumFractionDigits: 8,
  }).format(figure as `${number}`);

/** From a string, so that no digit gets lost in a JavaScript number. */
export const formatAmount = (amount: string, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.NumberFormat(intlLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    amount as `${number}`,
  );

/** Without cents, for round amounts. */
export const formatWhole = (amount: string, { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 0 }).format(amount as `${number}`);

export function formatAge(ageMonths: number, { retirement: texts }: Messages) {
  const months = ageMonths % 12;
  const withMonths = months === 1 ? texts.ageAndMonth : texts.ageAndMonths;
  return fill(months === 0 ? texts.age : withMonths, {
    years: String(Math.floor(ageMonths / 12)),
    months: String(months),
  });
}
