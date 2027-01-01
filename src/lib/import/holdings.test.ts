import { describe, expect, it } from "vitest";
import { checkHoldings, countNotPrinted, isIsin, toBePrinted, type HoldingsReading } from "./holdings";

const SHARES: HoldingsReading["positions"][number] = {
  name: "Musterfonds",
  isin: "CH0000000015",
  class: "shares",
  units: "120",
  price: "101.20",
  currency: "CHF",
  price_in_percent: false,
  exchange_rate: null,
  value: "12144.00",
  accrued_interest: null,
  purchase_price: null,
  cash_account_number: null,
};
const CASH = { ...SHARES, name: "Konto", isin: null, class: "cash", price: null } as const;
const DOLLARS = { ...SHARES, units: "10", price: "80.00", currency: "USD" };
const BOND = { ...SHARES, class: "bonds", units: "5000", price: "98.50", price_in_percent: true } as const;
const reading = (total: string, ...positions: HoldingsReading["positions"]): HoldingsReading => ({
  file: { id: "file:///a", name: "a.pdf" },
  bank: "Musterbank",
  account_numbers: ["CH00 0000 0000 0000 0777 7"],
  account_last_digits: null,
  account_type: "securities",
  currency: "CHF",
  holder_name: null,
  date: "2026-11-30",
  total,
  positions,
});
/** One dollar is 0.80 francs. */
const RATES = { day: "2026-11-30", perEuro: { CHF: "0.96", USD: "1.2" } };
const check = (total: string, ...positions: HoldingsReading["positions"]) =>
  checkHoldings(reading(total, ...positions), RATES, "2026-12-15");
const proven = { isProven: true, isConverted: false };

describe("checkHoldings", () => {
  it("accepts units times price as the value, and all values as the total", () => {
    const cash = { ...CASH, units: "100.50", value: "100.50" };
    expect(check("12244.50", SHARES, cash)).toEqual({ closing: "12244.50", values: ["12144.00", "100.50"], ...proven });
  });

  it("allows what rounding explains, and no more", () => {
    // 45.123 is anything from 45.1225 to 45.1235, so the value is 9047.06 to 9047.26.
    const fund = { ...SHARES, units: "45.123", price: "200.50" };
    expect(check("9047.16", { ...fund, value: "9047.16" })).toMatchObject(proven);
    expect(check("9048.16", { ...fund, value: "9048.16" })).toEqual({
      problems: ["Units times price, converted if needed, isn't the value. Position 1."],
    });
    // A whole number of shares is exact.
    expect(check("12145.00", { ...SHARES, value: "12145.00" })).toHaveProperty("problems");
  });

  it("knows values in whole francs", () => {
    const one = { ...SHARES, units: "1", price: "10.40", value: "10" };
    expect(check("21", one, one)).toEqual({ closing: "21.00", values: ["10.00", "10.00"], ...proven });
    expect(check("22", one, one)).toEqual({ problems: ["The values of the positions don't add up to the total."] });
  });

  it("converts with the printed rate, whichever way around it is", () => {
    expect(check("600.00", { ...DOLLARS, exchange_rate: "0.75", value: "600.00" })).toMatchObject(proven);
    expect(check("640.00", { ...DOLLARS, exchange_rate: "1.25", value: "640.00" })).toMatchObject(proven);
    expect(check("650.00", { ...DOLLARS, exchange_rate: "0.75", value: "650.00" })).toHaveProperty("problems");
  });

  it("converts with the stored rate if none is printed: up to 1% off, and somebody is asked", () => {
    expect(check("646.00", { ...DOLLARS, value: "646.00" })).toMatchObject({ isProven: true, isConverted: true });
    expect(check("647.00", { ...DOLLARS, value: "647.00" })).toHaveProperty("problems");
    const withoutRates = checkHoldings(reading("646.00", { ...DOLLARS, value: "646.00" }), null, "2026-12-15");
    expect(withoutRates).toMatchObject({ isProven: false, isConverted: false });
  });

  it("finds a bond's interest in its value, or next to it", () => {
    const counted = { closing: "4937.50", values: ["4937.50"], ...proven };
    expect(check("4937.50", { ...BOND, value: "4925.00", accrued_interest: "12.50" })).toEqual(counted);
    expect(check("4937.50", { ...BOND, value: "4937.50", accrued_interest: "12.50" })).toEqual(counted);
    expect(check("4925.00", { ...BOND, value: "4925.00", accrued_interest: "12.50" })).toHaveProperty("problems");
  });

  it("leaves out cash that is on an account of its own", () => {
    const cash = { ...CASH, units: "100.50", value: "100.50", cash_account_number: "CH00 0000 0000 0000 0123 4" };
    expect(check("12244.50", SHARES, cash)).toMatchObject({ closing: "12144.00", ...proven });
    const same = { ...cash, cash_account_number: "CH00 0000 0000 0000 0777 7" };
    expect(check("12244.50", SHARES, same)).toEqual({ problems: [expect.stringMatching(/^The cash isn't.*2\.$/)] });
  });

  it("accepts a position without a price as unproven, if the total adds up", () => {
    const fund = { ...SHARES, price: null };
    expect(check("12144.00", fund)).toMatchObject({ isProven: false });
    expect(check("12145.00", fund)).toHaveProperty("problems");
  });

  it("counts money owed", () => {
    expect(check("12043.50", SHARES, { ...CASH, units: "-100.50", value: "-100.50" })).toMatchObject(proven);
  });

  it("accepts a depot with nothing left", () => {
    expect(check("0.00")).toEqual({ closing: "0.00", values: [], ...proven });
  });

  it.each([
    ["a misread ISIN", { isin: "CH0000000051" }],
    ["different signs", { units: "-120" }],
    ["a rate within one currency", { exchange_rate: "0.75" }],
    ["a rate of zero", { currency: "USD", exchange_rate: "0.00" }],
    ["shares on a cash account", { cash_account_number: "CH00 0000 0000 0000 0123 4" }],
  ])("refuses %s", (_what, values) => {
    const result = check("12144.00", { ...SHARES, ...values });
    expect(result).toEqual({ problems: [expect.stringMatching(/Position 1\.$/)] });
  });

  it("refuses a day in the future", () => {
    expect(checkHoldings(reading("12144.00", SHARES), null, "2026-11-28")).toEqual({
      problems: ["The date is in the future."],
    });
  });
});

it("knows an ISIN by its last digit", () => {
  expect(["CH0000000015", "IE00SAMPLE04"].every(isIsin)).toBe(true);
  expect(["CH0000000016", "CH0000000051", "IE00SAMPLE40"].some(isIsin)).toBe(false);
});

it("looks for every figure and ISIN in the document, equal values as often as there are", () => {
  const one = { ...SHARES, units: "1234.5", price: "2", value: "2469.00", purchase_price: "1.75" };
  const printed = toBePrinted(reading("4938.00", one, one));
  const row = "CH00 0000 0015 1'234.5 2 2'469.00 1.75\n";
  expect(countNotPrinted(printed, `${row}${row}Total 4'938.00`)).toBe(0);
  expect(countNotPrinted(printed, `${row}Total 4'938.00`)).toBe(1);
  expect(countNotPrinted(printed, `${row}${row}Total 4'938`)).toBe(1);
  expect(countNotPrinted(printed, "")).toBe(6);
});
