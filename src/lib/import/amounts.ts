/** Money in hundredths of the currency, as a bigint: never a JavaScript number, which can't hold every amount exactly. */
export type Cents = bigint;

/** The form amounts have in a reading: a point, two decimals, a minus for money going out. */
export const AMOUNT_FORMAT = /^-?\d{1,12}\.\d{2}$/;

export function toCents(amount: string): Cents {
  if (!AMOUNT_FORMAT.test(amount)) {
    throw new Error("Not an amount");
  }
  return BigInt(amount.replace(".", ""));
}

export function fromCents(cents: Cents): string {
  const digits = String(cents < BigInt(0) ? -cents : cents).padStart(3, "0");
  return `${cents < BigInt(0) ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** A value to the cent, also one printed in whole francs. */
export function printedCents(printed: string): Cents {
  const [whole = "", decimals = ""] = printed.split(".");
  return toCents(`${whole}.${decimals.padEnd(2, "0")}`);
}

/** How often a figure is printed in a text, with exactly its decimals: for units, prices and rates, and whole francs. */
export function timesPrinted(figure: string, text: string): number {
  const [whole = "", decimals] = figure.replace("-", "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, "S");
  const [first = "", ...groups] = grouped.split("S");
  const separated = groups.length > 0 ? `|${first}(?<gap>[.,'’ ])${groups.join("\\k<gap>")}` : "";
  const end = decimals === undefined ? "" : `[.,]${decimals}`;
  const printed = new RegExp(`(?<!\\d)(?<!\\d[.,'’])(?:${whole}${separated})${end}(?!\\d)(?![.,'’]\\d)`, "g");
  return [...text.matchAll(printed)].length;
}

/**
 * With an optional thousands separator, which is the same throughout one amount. No percentages. Up to 12 digits before
 * the decimals, which also keeps the time it takes in proportion to the text.
 */
const PRINTED = /(?<![\d.,'’])(?:\d{1,3}([.,'’ ])\d{3}(?:\1\d{3}){0,2}|\d{1,12})[.,]\d{2}(?![\d.,]\d|\d| ?%)/g;

/** Every amount printed in a text and how often, without its sign: banks print money going out in many ways. */
export function amountsIn(text: string): Map<Cents, number> {
  const found = new Map<Cents, number>();
  const add = (cents: Cents, times: number) => found.set(cents, (found.get(cents) ?? 0) + times);
  for (const { 0: printed, index } of text.matchAll(PRINTED)) {
    add(BigInt(printed.replace(/\D/g, "")), 1);
    // "Total 12: 345 678.90" and "Page 3: 120 50.00": after a colon, the first group can be a number of its own.
    if (text[index - 1] === ":" && printed.includes(" ")) {
      amountsIn(printed.slice(printed.indexOf(" ") + 1)).forEach((times, amount) => add(amount, times));
    }
  }
  return found;
}
