import type { Cents } from "./amounts";
import { addDays } from "./periods";

/** Each month as German, English, French and Italian begin it, without accents. */
const MONTHS = [
  "jan|gen",
  "feb|fev",
  "mar",
  "apr|avr",
  "mai|may|mag",
  "jun|juin|giu",
  "jul|juil|lug",
  "aug|aou|ago",
  "sep|set",
  "okt|oct|ott",
  "nov",
  "dez|dec|dic",
];

/** Whether a day is printed in a text, in one of the usual ways. For the last day of a month, the month is enough. */
export function printsDay(day: string, text: string): boolean {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const [y = "", m = "", d = ""] = day.split("-");
  const year = `(?:${y}|${y.slice(2)})`;
  const month = `0?${Number(m)}`;
  const date = `0?${Number(d)}`;
  const name = `(?:${MONTHS[Number(m) - 1] ?? ""})[a-z]*\\.?`;
  const isMonthEnd = addDays(day, 1).endsWith("-01");
  return [
    `${date} ?[./-] ?${month} ?[./-] ?${year}`,
    `${month}/${date}/${y}`,
    `${y} ?[./-] ?${month} ?[./-] ?${date}`,
    `${y}${m}${d}`,
    `${y} ?年 ?${month} ?月 ?${date} ?日`,
    `${date}(?:\\.|st|nd|rd|th)? ?${name} ?${year}`,
    `${name} ?${date}(?:st|nd|rd|th)?,? ?${y}`,
    ...(isMonthEnd ? [`${name} ?${y}`, `(?<![./-] ?)${month} ?[./] ?${y}`, `${y} ?年 ?${month} ?月(?! ?\\d)`] : []),
  ].some((form) => new RegExp(`(?<![\\da-z])${form}(?!\\d)`).test(plain));
}

/** Whether the last digits of a number are printed by themselves, and not as part of another number or an amount. */
export const printsLastDigits = (digits: string, text: string) =>
  new RegExp(`(?<!\\d)(?<!\\d[.,'’])${digits}(?!\\d)(?![.,'’]\\d)`).test(text);

/**
 * Whether the document shows all that a reading depends on. If not, the figures can still be right, so somebody is
 * asked: the last day isn't printed, a balance of zero isn't, or there are amounts but no payment was read. `ofOthers`:
 * the amounts of the document's other accounts.
 */
export function isFullyPrinted(
  { lastDay, opening, closing, payments }: { lastDay: string; opening: Cents; closing: Cents; payments: unknown[] },
  text: string,
  printed: ReadonlyMap<Cents, number>,
  ofOthers: Cents[] = [],
): boolean {
  const abs = (cents: Cents) => (cents < BigInt(0) ? -cents : cents);
  const isExpected = (cents: Cents) => [BigInt(0), abs(opening), abs(closing), ...ofOthers].includes(cents);
  return (
    printsDay(lastDay, text) &&
    (closing !== BigInt(0) || printed.has(closing)) &&
    (payments.length > 0 || [...printed.keys()].every(isExpected))
  );
}
