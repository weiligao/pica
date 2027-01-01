/** What a CFI code (ISO 10962) says about a security: six letters, the first for its category, the second for its group. */
import type { HoldingClass } from "./holdings";

/** What a fund invests in, its fifth letter. Not derivatives, indexes or "other", which say nothing about the class. */
const FUND_ASSETS: Record<string, HoldingClass | undefined> = {
  E: "shares",
  B: "bonds",
  K: "bonds",
  V: "bonds",
  R: "real_estate",
  C: "commodities",
  L: "mixed",
};
/** Groups of debt that are no plain bond: structured products and certificates. */
const STRUCTURED = ["DS", "DE", "DD"];

/** Null if the code doesn't tell. */
export function classOfCfi(cfi: string): HoldingClass | null {
  const group = cfi.slice(0, 2);
  switch (cfi.charAt(0)) {
    case "E":
      // Structured ones, such as certificates on gold, and others that are no shares.
      return ["EY", "EM"].includes(group) ? null : "shares";
    case "D":
      return STRUCTURED.includes(group) ? null : "bonds";
    case "C":
      if (group === "CB") {
        return "real_estate";
      }
      // Ordinary funds and ETFs. In the other groups, the letter means something else.
      return ["CI", "CE"].includes(group) ? (FUND_ASSETS[cfi.charAt(4)] ?? null) : null;
    default:
      return null;
  }
}
