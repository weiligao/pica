import { describe, expect, it } from "vitest";
import {
  ahvPerMonth,
  areAgesPossible,
  atFirst,
  expectedAt,
  hasBoth,
  extraSaving,
  germanPensionAge,
  livable,
  simulate,
  usualMonth,
  type Assumptions,
  type Situation,
} from "./forecast";

const francs = (amount: number) => BigInt(amount * 100);
const NOTHING: Assumptions = {
  ...{ inflation: "0.00", health: "0.00", payoutTax: "0.00" },
  ...{ cash: "0.00", bonds: "0.00", shares: "0.00", other: "0.00" },
};
/** Retires at 65, and the money has to last for ten years. */
const person: Situation = {
  ...{ age: 63, retirementAge: 65, lastAge: 74, saving: francs(0), premium: francs(0) },
  ...{ pots: [], incomes: [], payouts: [] },
};
const pot = (amount: number, fromAge = 0) => ({
  class: "cash" as const,
  amount: francs(amount),
  fromAge,
  isTaxed: fromAge > 0,
});
const pension = (perMonth: number, fromAge = 65, isFixed = false) => ({
  ...{ source: "other" as const, id: "a", perMonth: francs(perMonth) },
  ...{ fromAge, isFixed },
});

describe("what somebody can live on", () => {
  it("is the savings spread over the years, and the pensions", () => {
    const situation = { ...person, pots: [pot(120_000)], incomes: [pension(2000)] };
    expect(livable(situation, "medium", NOTHING)).toBe(francs(3000));
    expect(simulate(situation, francs(3000), "medium", NOTHING).missingFrom).toBeNull();
    // 120'000 last for five years of 24'000 more than the pension.
    expect(simulate(situation, francs(4000), "medium", NOTHING).missingFrom).toBe(70);
  });

  it("is less if health insurance rises faster than prices, and otherwise the same", () => {
    const situation = { ...person, incomes: [pension(3000)], premium: francs(500) };
    const of = (health: string, inflation = "0.00") => livable(situation, "medium", { ...NOTHING, health, inflation });
    expect(of("0.00")).toBe(francs(3000));
    expect(of("2.00", "2.00")).toBe(francs(3000));
    expect(livable({ ...situation, premium: francs(0) }, "medium", { ...NOTHING, health: "10.00" })).toBe(francs(3000));
    // Two years until retirement: 500 * 1.1 * 1.1 = 605.
    const lastYear = { ...situation, lastAge: 65 };
    const missingFrom = (spending: number) =>
      simulate(lastYear, francs(spending), "medium", { ...NOTHING, health: "10.00" }).missingFrom;
    expect([missingFrom(2895), missingFrom(2896)]).toEqual([null, 65]);
  });

  it("is less the tax on retirement money paid as a capital, and only on that", () => {
    const of = (change: Partial<Situation>) =>
      livable({ ...person, ...change }, "medium", { ...NOTHING, payoutTax: "10.00" });
    expect(of({ pots: [pot(120_000)] })).toBe(francs(1000));
    expect(of({ pots: [pot(120_000, 60)] })).toBe(francs(900));
    expect(of({ payouts: [{ id: "a", fromAge: 65, amount: francs(120_000) }] })).toBe(francs(900));
  });

  it("includes what is saved until then, and is rounded down to ten francs", () => {
    expect(livable({ ...person, saving: francs(505) }, "medium", NOTHING)).toBe(francs(100));
  });

  it("is less if prices rise and more if the money grows", () => {
    const situation = { ...person, pots: [pot(120_000)] };
    const of = (change: Partial<Assumptions>) => livable(situation, "medium", { ...NOTHING, ...change });
    expect(of({ inflation: "2.00" })).toBeLessThan(francs(1000));
    expect(of({ cash: "2.00" })).toBeGreaterThan(francs(1000));
    expect(of({ inflation: "2.00", cash: "2.00" })).toBe(francs(1000));
    expect(of({ shares: "9.00" })).toBe(francs(1000));
    expect(livable(situation, "low", { ...NOTHING, cash: "1.00" })).toBeLessThan(of({ cash: "1.00" }));
  });

  it("counts a pension that stays the same in francs for less every year", () => {
    const rates = { ...NOTHING, inflation: "2.00" };
    const years = { ...person, age: 65, lastAge: 65 };
    expect(livable({ ...years, incomes: [pension(1000, 65, true)] }, "medium", rates)).toBe(francs(1000));
    expect(livable({ ...person, lastAge: 65, incomes: [pension(1000, 65, true)] }, "medium", rates)).toBe(francs(960));
    expect(livable({ ...person, incomes: [pension(1000)] }, "medium", rates)).toBe(francs(1000));
    expect(atFirst(pension(1000, 65, true), 63, rates)).toBe(BigInt(96116));
    expect(atFirst(pension(1000), 63, rates)).toBe(francs(1000));
  });

  it("doesn't use a Säule 3a before its age, nor a pension that hasn't begun", () => {
    const early = { ...person, age: 55, retirementAge: 58, lastAge: 67 };
    expect(livable({ ...early, pots: [pot(100_000, 60)] }, "medium", NOTHING)).toBe(francs(0));
    expect(simulate({ ...early, pots: [pot(24_000), pot(96_000, 60)] }, francs(1000), "medium", NOTHING)).toMatchObject(
      { missingFrom: null },
    );
    expect(livable({ ...early, incomes: [pension(2000)] }, "medium", NOTHING)).toBe(francs(0));
  });

  it("counts a capital paid out once, at retirement or later", () => {
    const payout = { id: "a", fromAge: 60, amount: francs(120_000) };
    expect(livable({ ...person, payouts: [payout] }, "medium", NOTHING)).toBe(francs(1000));
    const { years } = simulate({ ...person, payouts: [{ ...payout, fromAge: 66 }] }, francs(0), "medium", NOTHING);
    expect(years.slice(0, 5).map(({ wealth }) => wealth)).toEqual([0, 0, 0, 120_000, 120_000].map(francs));
    // Somebody already retired gets it now.
    const retired = { ...person, age: 70, payouts: [{ ...payout, fromAge: 65 }] };
    expect(livable(retired, "medium", NOTHING)).toBe(francs(2000));
  });

  it("pays debts first, and has nothing to live on while they are larger", () => {
    expect(livable({ ...person, pots: [pot(130_000), pot(-10_000)] }, "medium", NOTHING)).toBe(francs(1000));
    const indebted = { ...person, pots: [pot(-240_000)] };
    expect(livable(indebted, "medium", NOTHING)).toBe(francs(0));
    expect(simulate(indebted, francs(0), "medium", NOTHING).missingFrom).toBe(65);
    expect(livable({ ...indebted, saving: francs(15_000) }, "medium", NOTHING)).toBe(francs(1000));
  });

  it("keeps the mix when money is added or taken away", () => {
    const mixed = { ...person, pots: [pot(60_000), { ...pot(60_000), class: "shares" as const }] };
    expect(livable(mixed, "medium", NOTHING)).toBe(francs(1000));
    const some = livable(mixed, "medium", { ...NOTHING, shares: "4.00" });
    expect(some).toBeGreaterThan(francs(1000));
    expect(some).toBeLessThan(livable({ ...person, pots: [pot(120_000)] }, "medium", { ...NOTHING, cash: "4.00" }));
  });
});

describe("what has to be saved on top", () => {
  it("is just enough", () => {
    const situation = { ...person, pots: [pot(60_000)] };
    expect(extraSaving(situation, francs(500), NOTHING)).toBe(francs(0));
    expect(extraSaving(situation, francs(1000), NOTHING)).toBe(francs(2500));
  });

  it("is unknown after retirement", () => {
    expect(extraSaving({ ...person, age: 66 }, francs(1000), NOTHING)).toBeNull();
  });
});

describe("expectedAt", () => {
  const at = (age: number, pension: string | null, scenario: "expected" | "guaranteed" | "high" = "expected") => ({
    ...{ ageMonths: age * 12, scenario, pension, per: pension === null ? null : ("year" as const) },
    capital: "500000.00",
  });

  it("takes the last printed age up to retirement, or the first one after it", () => {
    const printed = [at(60, "12000.00"), at(65, "24000.00"), at(63, "18000.00")];
    expect(expectedAt(printed, 65, "medium")).toEqual({ kind: "pension", amount: "2000.00", fromAge: 65 });
    expect(expectedAt(printed, 64, "medium")).toEqual({ kind: "pension", amount: "1500.00", fromAge: 64 });
    expect(expectedAt(printed, 58, "medium")).toEqual({ kind: "pension", amount: "1000.00", fromAge: 60 });
  });

  it("takes the forecast for the outlook, and a capital only without a pension", () => {
    const printed = [at(65, "12000.00", "guaranteed"), at(65, "24000.00", "high")];
    expect(expectedAt(printed, 65, "low")?.amount).toBe("1000.00");
    expect(expectedAt(printed, 65, "high")?.amount).toBe("2000.00");
    expect(expectedAt([at(65, null)], 67, "medium")).toEqual({ kind: "capital", amount: "500000.00", fromAge: 67 });
    expect(expectedAt([], 65, "medium")).toBeNull();
  });

  it("takes the capital if somebody chose it and the document has one", () => {
    const both = [at(65, "24000.00")];
    expect(expectedAt(both, 65, "medium", true)).toEqual({ kind: "capital", amount: "500000.00", fromAge: 65 });
    const onlyPension = both.map((forecast) => ({ ...forecast, capital: null }));
    expect(expectedAt(onlyPension, 65, "medium", true)?.kind).toBe("pension");
    expect([both, onlyPension, [at(65, null)]].map(hasBoth)).toEqual([true, false, false]);
  });
});

it("knows the state pensions' rules", () => {
  expect(ahvPerMonth(francs(2400))).toBe(francs(2600));
  expect([1946, 1958, 1959, 1985].map(germanPensionAge)).toEqual([65, 66, 67, 67]);
});

it("refuses ages that don't go together", () => {
  const ages = { birthYear: 1985, retirementAge: 65, lastAge: 95 };
  expect(areAgesPossible(ages, 2027)).toBe(true);
  for (const wrong of [{ birthYear: 1899 }, { birthYear: 2028 }, { lastAge: 64 }, { birthYear: 1930 }]) {
    expect(areAgesPossible({ ...ages, ...wrong }, 2027)).toBe(false);
  }
});

describe("usualMonth", () => {
  const paid = (month: string, category: string | null, amount: string, holder = "anna") => ({
    ...{ month, category, holder, accountId: "a", amount },
  });
  const all = [
    paid("2026-10", "income", "6000.00"),
    paid("2026-10", "groceries", "-900.00"),
    paid("2026-10", "shopping", "100.00"),
    paid("2026-10", "pension_saving", "-500.00"),
    paid("2026-11", "income", "6000.00"),
    paid("2026-11", null, "-1229.00"),
    paid("2026-12", "income", "9000.00"),
    paid("2026-11", "groceries", "-5000.00", "beat"),
  ];
  const months = (missing: string) =>
    ["2026-10", "2026-11", "2026-12"].map((month) => ({ month, missing: month === "2026-12" ? [missing] : [] }));

  it("is the average of complete months, without what is put aside", () => {
    expect(usualMonth(all, months("a"), "anna", ["a"])).toEqual({ spending: "1010.00", saving: "4980.00", months: 2 });
  });

  it("takes pensions, interest and dividends for income, and leaves out a tenant's deposit", () => {
    const others = [
      paid("2026-10", "pension_income", "200.00"),
      paid("2026-11", "investment_income", "200.00"),
      paid("2026-11", "rent_deposit", "4000.00"),
    ];
    expect(usualMonth([...all, ...others], months("a"), "anna", ["a"])).toEqual({
      ...{ spending: "1010.00", saving: "5180.00", months: 2 },
    });
  });

  it("counts a month in which only somebody else's statement is missing", () => {
    expect(usualMonth(all, months("b"), "anna", ["a"])?.months).toBe(3);
  });

  it("needs a complete month, and takes the last twelve", () => {
    expect(usualMonth([], months("a"), "anna", ["a"])).toBeNull();
    const long = Array.from(
      { length: 14 },
      (_, i) => `20${String(25 + Math.floor(i / 12))}-${String((i % 12) + 1).padStart(2, "0")}`,
    );
    const many = long.map((month, i) => paid(month, "groceries", i < 2 ? "-9000.00" : "-100.00"));
    expect(
      usualMonth(
        many,
        long.map((month) => ({ month, missing: [] })),
        "anna",
        ["a"],
      ),
    ).toEqual({
      ...{ spending: "100.00", saving: "0.00", months: 12 },
    });
  });
});
