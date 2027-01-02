import { describe, expect, it } from "vitest";
import { checkTrades, documentKindOf, tradesToBePrinted, type TradesReading } from "./trades";

type Trade = TradesReading["trades"][number];
const BUY: Trade = {
  ...{ kind: "buy", date: "2026-12-15", name: "Sample ETF America", isin: "IE00SAMPLE04" },
  ...{ units: "10", price: "82.50", currency: "USD", price_in_percent: false, accrued_interest: null },
  charges: [
    { kind: "fee", amount: "20.00", currency: "CHF" },
    { kind: "fee", amount: "1.00", currency: "CHF" },
  ],
  ...{ exchange_rate: "0.80", amount: "681.00", amount_currency: "CHF", reference: null },
};
const IN_FRANCS = { currency: "CHF", exchange_rate: null, charges: [] };
const RATES = { day: "2026-12-15", perEuro: { CHF: "0.95", USD: "1.1875" } };
const reading = (...trades: Trade[]): TradesReading => ({
  ...{ file: { id: "x", name: "x.pdf" }, bank: "Musterbank", account_numbers: ["CH00 0000 0000 0000 0777 7"] },
  ...{ account_last_digits: null, title: "Purchase", date: "2026-12-15", trades },
});
const check = (values: Partial<Trade> = {}, rates: typeof RATES | null = null) => {
  const checked = checkTrades(reading({ ...BUY, ...values }), [rates], "2026-12-31");
  return "problems" in checked ? checked.problems.join(" ") : checked.trades[0];
};

describe("a trade that adds up", () => {
  it.each<[string, Partial<Trade>, object]>([
    ["a purchase in another currency", {}, { fees: "21.00", isProven: true, isConverted: false }],
    ["with the rate the other way around", { exchange_rate: "1.25" }, { isProven: true }],
    [
      "with a charge in the other currency",
      { charges: [{ kind: "fee", amount: "10.00", currency: "USD" }], amount: "668.00" },
      { fees: "8.00" },
    ],
    [
      "a sale, which costs take away from",
      { ...IN_FRANCS, kind: "sell", charges: [{ kind: "fee", amount: "5.00", currency: "CHF" }], amount: "820.00" },
      { fees: "5.00" },
    ],
    [
      "a dividend, with each tax apart",
      {
        ...{ ...IN_FRANCS, kind: "income", units: "120", price: "1.60", amount: "95.00" },
        charges: [
          { kind: "swiss_tax", amount: "67.20", currency: "CHF" },
          { kind: "other_tax", amount: "29.80", currency: "CHF" },
        ],
      },
      { fees: "0.00", swissTax: "67.20", otherTax: "29.80", isProven: true },
    ],
    [
      "a bond with accrued interest",
      {
        ...IN_FRANCS,
        units: "5000",
        price: "98.5",
        price_in_percent: true,
        accrued_interest: "12.50",
        amount: "4937.50",
      },
      { isProven: true },
    ],
    ["rounded to 5 centimes", { ...IN_FRANCS, units: "3", price: "10.11", amount: "30.35" }, { isProven: true }],
    ["units without money", { ...IN_FRANCS, kind: "exchange_in", price: null, amount: null }, { isProven: true }],
  ])("%s", (_what, values, expected) => {
    expect(check(values)).toMatchObject(expected);
  });

  it("is converted roughly with a stored rate if none is printed", () => {
    expect(check({ exchange_rate: null }, RATES)).toMatchObject({ isProven: true, isConverted: true });
    expect(check({ exchange_rate: null, amount: "720.00" }, RATES)).toMatch(/doesn't come close/);
  });

  it("isn't proven without a price, or as a fee", () => {
    expect(check({ ...IN_FRANCS, price: null })).toMatchObject({ isProven: false });
    const fee = { ...IN_FRANCS, kind: "fee", units: null, price: null, amount: "36" } as const;
    expect(check(fee)).toMatchObject({ isProven: false, fees: "36.00" });
  });
});

it.each<[string, Partial<Trade>, RegExp]>([
  ["the amount is wrong", { ...IN_FRANCS, amount: "826.00" }, /isn't the amount/],
  ["a charge is left out", { charges: [] }, /isn't the amount/],
  ["a sale is read as a purchase", { kind: "sell" }, /isn't the amount/],
  ["the amount is missing", { amount: null }, /amount is missing/],
  ["the units are missing", { units: null }, /How many/],
  ["an ISIN is misread", { isin: "IE00SAMPLE05" }, /ISIN/],
  ["it is in the future", { date: "2027-02-01" }, /future/],
  ["a fee has units", { kind: "fee" }, /A fee has no units/],
  ["a transfer has charges", { kind: "transfer_in" }, /has no charges/],
  ["there is a rate for one currency", { currency: "CHF" }, /only between two currencies/],
  [
    "a charge is in a third currency",
    { charges: [{ kind: "fee", amount: "1.00", currency: "EUR" }] },
    /in the currency/,
  ],
])("is read again if %s", (_what, values, problem) => {
  expect(check(values)).toMatch(problem);
});

it("has to be printed, an amount as often as it was paid", () => {
  const { figures, isins } = tradesToBePrinted(reading(BUY, BUY));
  expect(figures).toContainEqual(["681.00", 2]);
  expect(figures).toContainEqual(["82.50", 1]);
  expect(isins).toEqual(["IE00SAMPLE04"]);
});

it("is filed by what it is about", () => {
  expect(documentKindOf([{ kind: "fee" }, { kind: "income" }, { kind: "sell" }])).toBe("trade");
  expect(documentKindOf([{ kind: "fee" }, { kind: "income" }])).toBe("dividend");
  expect(documentKindOf([{ kind: "fee" }])).toBe("cost_information");
});
