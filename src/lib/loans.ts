import { fromCents, toCents } from "./import/amounts";

/** How long a loan's rate holds. `saron`: it follows the Swiss market's daily rate, plus what the bank adds. */
export const RATE_KINDS = ["fixed", "saron", "variable"] as const;
export type RateKind = (typeof RATE_KINDS)[number];

/** A share as two whole numbers, as a third isn't exact in percent. */
export interface Share {
  numerator: number;
  denominator: number;
}

const ZERO = BigInt(0);
const TWO = BigInt(2);

const partOf = (all: bigint, { numerator, denominator }: Share) =>
  (all * BigInt(numerator) * TWO + BigInt(denominator)) / (BigInt(denominator) * TWO);

/** A share in percent, to one decimal. */
export function percentOf(share: Share): string {
  const tenths = String(partOf(BigInt(1000), share)).padStart(2, "0");
  return `${tenths.slice(0, -1)}.${tenths.slice(-1)}`.replace(/\.0$/, "");
}

/** Somebody's part of a debt, without its sign and rounded to the cent, and their share in percent. */
export function partOfDebt(debt: string, share: Share): { amount: string; percent: string } {
  const cents = toCents(debt);
  return { amount: fromCents(partOf(cents < ZERO ? -cents : cents, share)), percent: percentOf(share) };
}
