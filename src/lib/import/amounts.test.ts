import { describe, expect, it } from "vitest";
import { amountsIn, fromCents, toCents } from "./amounts";

const found = (text: string) => [...amountsIn(text)].map(String);

describe("fromCents", () => {
  it.each(["0.00", "0.05", "-0.05", "1.00", "-1234.50", "999999999999.99"])("gives %s back", (amount) => {
    expect(fromCents(toCents(amount))).toBe(amount);
  });
});

describe("toCents", () => {
  it("keeps every digit", () => {
    expect(toCents("1234.50")).toBe(BigInt(123450));
    expect(toCents("-0.05")).toBe(BigInt(-5));
    expect(toCents("999999999999.99")).toBe(BigInt("99999999999999"));
  });

  it.each(["1'234.50", "12.5", "12", "1e3", ""])("refuses %j", (text) => {
    expect(() => toCents(text)).toThrow("Not an amount");
  });
});

describe("amountsIn", () => {
  it.each(["1'234.50", "1’234.50", "1,234.50", "1.234,50", "1 234.50", "1234.50", "-1'234.50", "1'234.50-"])(
    "finds %s",
    (text) => {
      expect(found(`Total ${text} CHF`)).toEqual(["123450"]);
    },
  );

  it("leaves dates, versions and longer numbers alone", () => {
    expect(found("05.11.2026 1.2.3 12.345 3.14159")).toEqual([]);
  });

  it("also finds an amount after a number that follows a colon", () => {
    expect(found("Page:3 120.00")).toContain("12000");
  });
});
