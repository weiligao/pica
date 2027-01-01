import { describe, expect, it } from "vitest";
import type { AccountType } from "./accounts";
import type { HoldingClass } from "./holdings";
import { balances, byDay, spread } from "./spread";

// Made-up rates and balances.
const rates = { day: "2026-11-30", perEuro: { CHF: "0.950000" } };
const anna = { id: "anna", name: "Anna" };
const beat = { id: "beat", name: "Beat" };
const account = (
  type: AccountType | "property",
  currency: string,
  balance: string,
  holder: typeof anna | null = anna,
) => ({
  id: crypto.randomUUID(),
  counts: true,
  type,
  currency,
  balance,
  holder,
});
const inCHF = (accounts: ReturnType<typeof account>[]) => spread(accounts, "CHF", rates);

describe("spread", () => {
  const family = [
    account("everyday", "CHF", "500.00"),
    account("savings", "EUR", "1000.00"),
    account("savings", "CHF", "3550.00", beat),
    account("card", "CHF", "-20.00", null),
    account("everyday", "EUR", "-100.00", beat),
  ];

  it("groups what the family has, the largest part first", () => {
    const result = inCHF(family);
    expect(result?.byType).toEqual([
      {
        type: "savings",
        converted: "4500.00",
        share: 90,
        sums: [
          { currency: "EUR", sum: "1000.00" },
          { currency: "CHF", sum: "3550.00" },
        ],
      },
      { type: "everyday", converted: "500.00", share: 10, sums: [{ currency: "CHF", sum: "500.00" }] },
    ]);
    expect(result?.byHolder.map(({ holder, converted, share }) => [holder?.name, converted, share])).toEqual([
      ["Beat", "3550.00", 71],
      ["Anna", "1450.00", 29],
    ]);
    expect(result?.byCurrency.map(({ currency, converted, share }) => [currency, converted, share])).toEqual([
      ["CHF", "4050.00", 81],
      ["EUR", "950.00", 19],
    ]);
  });

  it("keeps debts apart, whatever the account's type", () => {
    const result = inCHF(family);
    expect(result?.assets.converted).toBe("5000.00");
    expect(result?.debts.converted).toBe("-115.00");
    expect(result?.together.converted).toBe("4885.00");
    expect(result?.debtAccounts.map(({ type, converted }) => [type, converted])).toEqual([
      ["everyday", "-95.00"],
      ["card", "-20.00"],
    ]);
  });

  it("gives the same total however the accounts are grouped", () => {
    // 0.095 each, so 0.10: 0.30 together, but 0.29 if they were added up before converting.
    const cents = [
      account("everyday", "EUR", "0.10"),
      account("savings", "EUR", "0.10"),
      account("savings", "EUR", "0.10"),
    ];
    const result = inCHF(cents);
    expect(result?.assets.converted).toBe("0.30");
    expect(result?.byType.map(({ converted }) => converted)).toEqual(["0.20", "0.10"]);
    expect(result?.byHolder.map(({ converted }) => converted)).toEqual(["0.30"]);
    expect(result?.byCurrency.map(({ converted }) => converted)).toEqual(["0.30"]);
  });

  it("counts what depots and pension accounts hold by its class, and adds up to the same total", () => {
    const held = (type: AccountType, balance: string, ...parts: [HoldingClass, string][]) => ({
      ...account(type, "CHF", balance),
      held: parts.map(([key, value]) => ({ class: key, value })),
    });
    const classes = (...accounts: ReturnType<typeof held>[]) =>
      inCHF(accounts)?.byClass.map(({ class: key, converted, share }) => [key, converted, share]);
    const cash = { ...account("savings", "CHF", "1000.00"), held: undefined };
    expect(
      spread(
        [
          cash,
          { ...account("pension", "CHF", "500.00"), held: undefined },
          held("pension", "2000.00", ["shares", "2000.00"]),
          held("securities", "6500.00", ["shares", "4000.00"], ["bonds", "2000.00"], ["cash", "500.00"]),
        ],
        "CHF",
        rates,
      )?.byClass,
    ).toEqual([
      { class: "shares", converted: "6000.00", share: 60 },
      { class: "cash", converted: "2000.00", share: 20 },
      { class: "bonds", converted: "2000.00", share: 20 },
    ]);
    // The printed total may differ from the values by rounding; the largest part takes the rest.
    expect(classes(held("securities", "100.02", ["bonds", "50.00"], ["shares", "50.01"]))).toEqual([
      ["shares", "50.02", 50],
      ["bonds", "50.00", 50],
    ]);
    // Borrowed money makes the others smaller alike.
    expect(
      classes(held("securities", "800.00", ["shares", "750.00"], ["bonds", "250.00"], ["cash", "-200.00"])),
    ).toEqual([
      ["shares", "600.00", 75],
      ["bonds", "200.00", 25],
    ]);
    expect(classes(held("securities", "10.00"), held("pension", "5.00"))).toEqual([["unknown", "15.00", 100]]);
    expect(
      inCHF([account("pension_fund", "CHF", "75.00"), account("life_insurance", "CHF", "25.00")])?.byClass,
    ).toEqual([
      { class: "pension_fund", converted: "75.00", share: 75 },
      { class: "life_insurance", converted: "25.00", share: 25 },
    ]);
  });

  it("doesn't know what is in a depot or another account that only ever had payments", () => {
    const result = inCHF([account("securities", "CHF", "1.00"), account("other", "CHF", "1.00")]);
    expect(result?.byClass).toEqual([{ class: "unknown", converted: "2.00", share: 100 }]);
  });

  it("keeps mortgages without a value of their property apart from every sum, but counts other loans as debts", () => {
    const loans = [
      { ...account("mortgage", "CHF", "-1000.00"), counts: false },
      { ...account("mortgage", "EUR", "-2000.00", beat), counts: false },
      account("loan", "CHF", "-15.00"),
    ];
    const [before, after] = [inCHF(family), inCHF([...family, ...loans])];
    expect(after?.mortgageAccounts.map(({ converted }) => converted)).toEqual(["-1900.00", "-1000.00"]);
    expect(after?.debts.converted).toBe("-130.00");
    expect(after?.together.converted).toBe("4870.00");
    expect(after?.byType).toEqual(before?.byType);
  });

  it("counts property by itself, and lists a mortgage once whoever owes it", () => {
    const mortgage = account("mortgage", "EUR", "-100.00");
    const result = inCHF([
      account("property", "CHF", "300.00"),
      account("property", "CHF", "600.00", beat),
      account("savings", "CHF", "100.00"),
      mortgage,
      { ...mortgage, balance: "-200.00", holder: beat },
      account("card", "CHF", "-100.00"),
    ]);
    expect(result?.byType.map(({ type, share }) => [type, share])).toEqual([
      ["property", 90],
      ["savings", 10],
    ]);
    expect(result?.byClass.map(({ class: key, share }) => [key, share])).toEqual([
      ["property", 90],
      ["cash", 10],
    ]);
    expect(result?.together.converted).toBe("615.00");
    expect(result?.debtAccounts.map(({ balance, converted, holders }) => [balance, converted, holders])).toEqual([
      ["-300.00", "-285.00", [anna, beat]],
      ["-100.00", "-100.00", [anna]],
    ]);
  });

  it("rounds a share to the nearest percent", () => {
    const shares = (...amounts: string[]) =>
      inCHF(amounts.map((amount, i) => account(i ? "savings" : "everyday", "CHF", amount)))?.byType.map(
        ({ share }) => share,
      );
    expect(shares("1.00", "2.00")).toEqual([67, 33]);
    expect(shares("0.01", "9999999999.99")).toEqual([100, 0]);
  });

  it("has no parts without assets: empty accounts and debts alone", () => {
    const result = inCHF([account("everyday", "CHF", "0.00"), account("card", "CHF", "-5.00")]);
    expect(result).toMatchObject({
      assets: { converted: "0.00" },
      byType: [],
      byClass: [],
      byHolder: [],
      byCurrency: [],
    });
    expect(result?.debtAccounts).toHaveLength(1);
  });

  it("shares nothing if a rate is missing, as a part would be left out", () => {
    expect(inCHF([...family, account("savings", "XAU", "1.00")])).toBeNull();
    expect(spread(family, "CHF", null)).toBeNull();
  });
});

it("leaves accounts without a balance out", () => {
  expect(
    balances([
      { currency: "CHF", balance: null },
      { currency: "EUR", balance: "1.00" },
    ]),
  ).toEqual([{ currency: "EUR", sum: "1.00" }]);
});

it("groups accounts by the day of their balance, the latest first", () => {
  const days = ["2026-10-31", "2026-11-30", "2026-10-31"].map((balanceDay, id) => ({ id, balanceDay }));
  expect(byDay(days).map(({ day, accounts }) => [day, accounts.map(({ id }) => id)])).toEqual([
    ["2026-11-30", [1]],
    ["2026-10-31", [0, 2]],
  ]);
});
