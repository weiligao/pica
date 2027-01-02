import { describe, expect, it } from "vitest";
import {
  grossIncome,
  partOfRent,
  partOfTyped,
  residencyIn,
  returnsIn,
  shareIn,
  taxYear,
  taxYears,
  treatmentOf,
  type Residency,
  type TradeOfYear,
} from "./taxes";

const YEAR = taxYear(2026);
const living = (firstDay: string, country: Residency["country"], canton: Residency["canton"] = null): Residency => ({
  ...{ id: firstDay, firstDay, country, canton, hasOtherHome: false },
});
const anna = { id: "anna", name: "Anna", isFamily: true };
const beat = { id: "beat", name: "Beat", isFamily: true };
const half = { numerator: 1, denominator: 2 };
const whole = { numerator: 1, denominator: 1 };

it("shows the last two years that are over", () => {
  expect(taxYears("2027-01-02")).toEqual([2026, 2025]);
});

describe("where somebody lived in a year", () => {
  it("is split on the day they moved, whatever the order of the rows", () => {
    const { stays, unknown } = residencyIn([living("2026-07-01", "DE"), living("2010-01-01", "CH", "BE")], YEAR);
    expect(stays.map(({ country, days }) => [country, days.firstDay, days.lastDay])).toEqual([
      ["CH", "2026-01-01", "2026-06-30"],
      ["DE", "2026-07-01", "2026-12-31"],
    ]);
    expect(unknown).toBeNull();
  });

  it("leaves out what ended before or starts after, and names the days nobody knows", () => {
    const rows = [living("2010-01-01", "CH", "BE"), living("2026-01-01", "DE"), living("2027-01-01", "other")];
    expect(residencyIn(rows, YEAR).stays.map(({ country }) => country)).toEqual(["DE"]);
    expect(residencyIn([living("2026-03-01", "DE")], YEAR).unknown).toEqual({
      ...{ firstDay: "2026-01-01", lastDay: "2026-02-28" },
    });
    expect(residencyIn([living("2027-01-01", "DE")], YEAR)).toEqual({ stays: [], unknown: YEAR });
  });
});

describe("the returns", () => {
  const staysOf = (...rows: Residency[]) => residencyIn(rows, YEAR).stays;
  const swiss = staysOf(living("2010-01-01", "CH", "BE"));
  const german = staysOf(living("2010-01-01", "DE"));
  const kinds = (stays: typeof swiss, ...owned: { country: "CH" | "DE" | "other" }[]) =>
    returnsIn(stays, owned).map(({ country, isWhole }) => `${country} ${isWhole ? "whole" : "property"}`);

  it("are one for each country lived in, and for each with a property", () => {
    expect(kinds(swiss)).toEqual(["CH whole"]);
    expect(kinds(swiss, { country: "CH" }, { country: "DE" })).toEqual(["CH whole", "DE property"]);
    expect(kinds(german, { country: "CH" }, { country: "other" })).toEqual(["CH whole", "DE whole"]);
    expect(kinds(staysOf(living("2010-01-01", "CH", "BE"), living("2026-07-01", "DE")))).toEqual([
      ...["CH whole", "DE whole"],
    ]);
    expect(kinds(staysOf(living("2010-01-01", "other")))).toEqual([]);
  });

  it("are none while nobody has said where somebody lived", () => {
    expect(kinds([], { country: "CH" })).toEqual([]);
  });

  it("say what a property abroad means, only for who lives in the country", () => {
    const [atHome, abroad] = returnsIn(swiss, [{ country: "DE" }]);
    expect(atHome && ["CH", "DE", "other"].map((each) => treatmentOf(atHome, each as "CH"))).toEqual([
      ...[null, "only_rate", "other_country"],
    ]);
    expect(abroad && treatmentOf(abroad, "DE")).toBeNull();
    const own = returnsIn(german, [{ country: "CH" }]);
    expect(own.map((each) => treatmentOf(each, "CH"))).toEqual([null, "credited"]);
  });
});

it("finds the share somebody had in a year, also of a property sold during it", () => {
  const shares = [
    { firstDay: "2026-05-01", shares: [{ ...whole, owner: beat }] },
    {
      firstDay: "2020-01-01",
      shares: [
        { ...half, owner: anna },
        { ...half, owner: beat },
      ],
    },
  ];
  expect(shareIn(shares, "anna", YEAR)).toMatchObject(half);
  expect(shareIn(shares, "beat", YEAR)).toMatchObject(whole);
  expect(shareIn(shares, "anna", taxYear(2027))).toBeNull();
});

it("adds up somebody's part by the shares of each day, and gives no sum without a rate", () => {
  const both = [
    { ...half, owner: anna },
    { ...half, owner: beat },
  ];
  const entries = [
    { what: "rent" as const, category: "rental_income" as const, amount: "1000.00", shares: both },
    {
      what: "rent" as const,
      category: "rental_income" as const,
      amount: "1000.00",
      shares: [{ ...whole, owner: beat }],
    },
    { what: "cost" as const, category: "property_upkeep" as const, amount: "-300.00", shares: both },
    { what: "interest" as const, category: "loan_interest" as const, amount: null, shares: both },
  ];
  expect(partOfRent(entries, "anna")).toEqual({
    ...{ rent: "500.00", costs: "-150.00", interest: null },
    costsBy: [{ category: "property_upkeep", amount: "-150.00" }],
  });
  expect(partOfRent(entries, "beat")).toMatchObject({ rent: "1500.00", costs: "-150.00", interest: null });
});

it("gives somebody who sold in the year their part of the rental value, and of nothing on its last day", () => {
  const shares = [
    { firstDay: "2020-01-01", shares: [anna, beat].map((owner) => ({ ...half, owner })) },
    { firstDay: "2026-07-01", shares: [{ ...whole, owner: beat }] },
  ];
  const typed = { taxValue: "400000.00", rentalValue: "18000.00", fundBalance: null };
  expect(partOfTyped(typed, shares, "anna", YEAR)).toEqual({
    ...{ taxValue: null, rentalValue: "9000.00", fundBalance: null },
  });
  expect(partOfTyped(typed, shares, "beat", YEAR)).toEqual({ ...typed });
});

it("adds up income before taxes and fees, by currency and apart with the Swiss withholding tax", () => {
  const trade = (changes: Partial<TradeOfYear>): TradeOfYear => ({
    ...{ id: "1", documentId: "1", kind: "income", day: "2026-07-10", name: "Muster", isin: null, units: null },
    ...{ price: null, currency: "CHF", isPriceInPercent: false, amount: "65.00", amountCurrency: "CHF" },
    ...{ fees: "0.00", swissTax: "35.00", otherTax: "0.00", ...changes },
  });
  const abroad = { amountCurrency: "USD", amount: "84.00", fees: "1.00", swissTax: "0.00", otherTax: "15.00" };
  expect(grossIncome([trade(abroad), trade({}), trade({}), trade({ kind: "sell", amount: "500.00" })])).toEqual([
    { hasSwissTax: true, currency: "CHF", sum: "200.00" },
    { hasSwissTax: false, currency: "USD", sum: "100.00" },
  ]);
});
