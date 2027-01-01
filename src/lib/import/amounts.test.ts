import { describe, expect, it } from "vitest";
import { amountsIn, fromCents, timesPrinted, toCents } from "./amounts";

const found = (text: string) => [...amountsIn(text).keys()].map(String);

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

  it("counts how often each is printed, and leaves percentages out", () => {
    expect([...amountsIn("45.60 Shop 45.60- 1'800.00 0.25% 1.50 %")]).toEqual([
      [BigInt(4560), 2],
      [BigInt(180000), 1],
    ]);
  });

  it("takes no longer than the text is", () => {
    const start = performance.now();
    amountsIn("111 ".repeat(250_000));
    amountsIn(": 1 111.11".repeat(100_000));
    expect(performance.now() - start).toBeLessThan(5_000);
  });

  it("leaves dates, versions and longer numbers alone", () => {
    expect(found("05.11.2026 1.2.3 12.345 3.14159")).toEqual([]);
  });

  it("also finds an amount after a number that follows a colon", () => {
    expect(found("Page:3 120.00")).toContain("12000");
  });
});

describe("timesPrinted", () => {
  it("finds a figure with its decimals, however thousands are separated", () => {
    expect(timesPrinted("1234567.125", "1'234'567.125 1,234,567.125 1234567.125 1 234 567,125")).toBe(4);
    expect(timesPrinted("-120", "Units 120 CHF 101.20, 120%")).toBe(2);
    expect(timesPrinted("1234", "1'234 CHF")).toBe(1);
  });

  it("doesn't take a part of another figure for it", () => {
    for (const other of ["1120", "1201", "120.5", "1'120", "120'000", "30.120"]) {
      expect([other, timesPrinted("120", other)]).toEqual([other, 0]);
    }
    expect(timesPrinted("45.12", "45.123 145.12")).toBe(0);
  });
});
