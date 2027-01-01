import { fromCents, toCents } from "./import/amounts";

/** What a pension is printed for. */
export type PensionPer = "month" | "year";

/** A pension a month, rounded to the cent. */
export function perMonth(pension: string, per: PensionPer): string {
  const cents = toCents(pension);
  return per === "month" ? pension : fromCents((cents * BigInt(2) + BigInt(12)) / BigInt(24));
}
