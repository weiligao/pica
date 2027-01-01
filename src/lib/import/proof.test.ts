import { describe, expect, it } from "vitest";
import { amountsIn, toCents } from "./amounts";
import { isFullyPrinted, printsDay, printsLastDigits } from "./proof";

describe("printsDay", () => {
  it.each([
    "01.11.2026 - 30.11.2026",
    "per 30.11.26",
    "30. 11. 2026",
    "30/11/2026",
    "11/30/2026",
    "2026-11-30",
    "20261130",
    "2026年11月30日",
    "30. November 2026",
    "30 nov. 2026",
    "November 30, 2026",
    "30 novembre 2026",
    "Kontoauszug November 2026",
    "Periode 11.2026",
    "2026年11月",
  ])("finds November 30, 2026 in %j", (text) => {
    expect(printsDay("2026-11-30", text)).toBe(true);
  });

  it.each(["30.11.2025", "30.12.2026", "130.11.2026", "30.11.20261", "November 2025", "29.11.2026", "2026"])(
    "doesn't find it in %j",
    (text) => {
      expect(printsDay("2026-11-30", text)).toBe(false);
    },
  );

  it("wants the day itself if it isn't the last of its month", () => {
    expect(printsDay("2026-03-04", "4. März 2026")).toBe(true);
    expect(printsDay("2026-03-04", "März 2026, 04.2026")).toBe(false);
  });
});

it("finds last digits only by themselves", () => {
  for (const text of ["XXXX 1234", "**1234", "Card 1234, CHF", "1234"]) {
    expect(printsLastDigits("1234", text)).toBe(true);
  }
  for (const text of ["51234", "12345", "1234.50", "5'1234", "12 34"]) {
    expect(printsLastDigits("1234", text)).toBe(false);
  }
});

describe("isFullyPrinted", () => {
  const isProven = (text: string, opening: string, closing: string, payments: unknown[] = []) =>
    isFullyPrinted(
      { lastDay: "2026-11-30", opening: toCents(opening), closing: toCents(closing), payments },
      text,
      amountsIn(text),
    );

  it("is sure of an account without payments only if no other amount is printed", () => {
    expect(isProven("30.11.2026 Balance 12'000.00, interest 0.25%", "12000.00", "12000.00")).toBe(true);
    expect(isProven("30.11.2026 Balance 12'000.00 Shop 45.60", "12000.00", "12000.00")).toBe(false);
  });

  it("wants to see a balance of zero, and the last day", () => {
    expect(isProven("30.11.2026 Balance 0.00", "0.00", "0.00")).toBe(true);
    expect(isProven("30.11.2026 Balance", "0.00", "0.00")).toBe(false);
    expect(isProven("30.11.2025 Balance 20.00", "0.00", "20.00", [{}])).toBe(false);
  });
});
