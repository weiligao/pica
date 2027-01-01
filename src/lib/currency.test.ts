import { describe, expect, it } from "vitest";
import { inOneCurrency, type TotalCurrency } from "./currency";

// Made-up rates.
const rates = { day: "2026-11-30", perEuro: { CHF: "0.950000", USD: "1.250000", JPY: "160.000000" } };
const one = (currency: string, sum: string, to: TotalCurrency = "CHF") =>
  inOneCurrency([[{ currency, sum }]], to, rates)?.total;

describe("inOneCurrency", () => {
  it("converts from and to the euro, and between two others", () => {
    expect(one("EUR", "100.00")).toBe("95.00");
    expect(one("CHF", "95.00", "EUR")).toBe("100.00");
    expect(one("USD", "125.00")).toBe("95.00");
    expect(one("JPY", "16000.00", "EUR")).toBe("100.00");
  });

  it("rounds to the nearest cent, a debt like the same amount of money", () => {
    // 0.0095, 0.0285 and exactly 0.095
    expect(one("EUR", "0.01")).toBe("0.01");
    expect(one("EUR", "0.03")).toBe("0.03");
    expect(one("EUR", "0.10")).toBe("0.10");
    expect(one("EUR", "-0.10")).toBe("-0.10");
    expect(one("EUR", "-0.03")).toBe("-0.03");
  });

  it("keeps every digit of a large amount", () => {
    expect(one("EUR", "999999999999.99")).toBe("949999999999.99");
    expect(one("CHF", "999999999999.99")).toBe("999999999999.99");
  });

  it("adds up the rounded parts, so that the total is the sum of what is shown", () => {
    const eur = [{ currency: "EUR", sum: "0.10" }];
    // 0.095 each: 0.19 together, but 0.20 as shown.
    expect(inOneCurrency([eur, eur], "CHF", rates)).toEqual({ total: "0.20", parts: ["0.10", "0.10"] });
    const both = [{ currency: "CHF", sum: "-10.00" }, ...eur];
    expect(inOneCurrency([both, []], "CHF", rates)).toEqual({ total: "-9.90", parts: ["-9.90", "0.00"] });
  });

  it("needs no rate for the wanted currency, and gives no total if another one has none", () => {
    const chf = [{ currency: "CHF", sum: "5.00" }];
    expect(inOneCurrency([chf], "CHF", null)?.total).toBe("5.00");
    expect(inOneCurrency([chf], "EUR", null)).toBeNull();
    expect(inOneCurrency([chf, [{ currency: "XAU", sum: "1.00" }]], "CHF", rates)).toBeNull();
  });

  it("refuses a rate it can't read", () => {
    expect(() =>
      inOneCurrency([[{ currency: "EUR", sum: "1.00" }]], "CHF", { day: "", perEuro: { CHF: "1e3" } }),
    ).toThrow("Not a rate");
  });
});
