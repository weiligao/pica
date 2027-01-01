import { fromCents, toCents } from "./import/amounts";

/** What a pension is printed for. */
export type PensionPer = "month" | "year";

/** What a forecast assumes, in the order shown. `expected`: the document doesn't say, as if there is only one. */
export const SCENARIOS = ["guaranteed", "expected", "low", "medium", "high"] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** By age, then from the most cautious forecast to the most optimistic one. */
export const inOrder = <E extends { ageMonths: number; scenario: Scenario; rate: string | null }>(expected: E[]): E[] =>
  [...expected].sort(
    (a, b) =>
      a.ageMonths - b.ageMonths ||
      SCENARIOS.indexOf(a.scenario) - SCENARIOS.indexOf(b.scenario) ||
      Number(a.rate) - Number(b.rate),
  );

/** A pension a month, rounded to the cent. */
export function perMonth(pension: string, per: PensionPer): string {
  const cents = toCents(pension);
  return per === "month" ? pension : fromCents((cents * BigInt(2) + BigInt(12)) / BigInt(24));
}
