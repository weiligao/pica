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

/** Somebody's part of a debt, without its sign and rounded to the cent, and their share in percent, to one decimal. */
export function partOfDebt(debt: string, { numerator, denominator }: Share): { amount: string; percent: string } {
  const cents = toCents(debt);
  const part = (all: bigint) => (all * BigInt(numerator) * TWO + BigInt(denominator)) / (BigInt(denominator) * TWO);
  const tenths = String(part(BigInt(1000))).padStart(2, "0");
  return {
    amount: fromCents(part(cents < ZERO ? -cents : cents)),
    percent: `${tenths.slice(0, -1)}.${tenths.slice(-1)}`.replace(/\.0$/, ""),
  };
}
