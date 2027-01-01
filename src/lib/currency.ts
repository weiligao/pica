import { fromCents, toCents, type Cents } from "./import/amounts";

/** What totals can be shown in; the first unless a person chooses. */
export const TOTAL_CURRENCIES = ["CHF", "EUR"] as const;
export type TotalCurrency = (typeof TOTAL_CURRENCIES)[number];

/** What one euro costs on a day, by currency. The euro itself isn't in it. */
export interface Rates {
  day: string;
  perEuro: Record<string, string>;
}

export interface Sum {
  currency: string;
  sum: string;
}

/** As many decimals as the database keeps. */
export const RATE_FORMAT = /^\d{1,12}(\.\d{1,6})?$/;

/** A rate in millionths, as a bigint: never a JavaScript number. */
function toMillionths(rate: string): bigint {
  if (!RATE_FORMAT.test(rate)) {
    throw new Error("Not a rate");
  }
  const [whole = "", decimals = ""] = rate.split(".");
  return BigInt(whole + decimals.padEnd(6, "0"));
}

/** Half a cent is rounded away from zero, so that a debt is rounded like the same amount of money. */
function divide(cents: Cents, by: bigint): Cents {
  const half = (cents < BigInt(0) ? -by : by) / BigInt(2);
  return (cents + half) / by;
}

/** Null without a rate. */
export function convert({ currency, sum }: Sum, to: TotalCurrency, rates: Rates | null): Cents | null {
  if (currency === to) {
    return toCents(sum);
  }
  const perEuro: Record<string, string | undefined> = { ...rates?.perEuro, EUR: "1" };
  const [from, target] = [perEuro[currency], perEuro[to]];
  return from && target ? divide(toCents(sum) * toMillionths(target), toMillionths(from)) : null;
}

const add = (amounts: Cents[]) => amounts.reduce((total, amount) => total + amount, BigInt(0));

/**
 * Each group's sums in one currency, and all groups together: the total of the rounded parts, so that what a page shows
 * adds up. Null if a rate is missing, as a total that leaves something out would be wrong.
 */
export function inOneCurrency(
  groups: Sum[][],
  to: TotalCurrency,
  rates: Rates | null,
): { total: string; parts: string[] } | null {
  const parts: Cents[] = [];
  for (const group of groups) {
    const converted = group.map((sum) => convert(sum, to, rates)).filter((cents) => cents !== null);
    if (converted.length < group.length) {
      return null;
    }
    parts.push(add(converted));
  }
  return { total: fromCents(add(parts)), parts: parts.map(fromCents) };
}
