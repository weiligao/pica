import { describe, expect, it } from "vitest";
import type { AccountType } from "./accounts";
import type { Category } from "./categories";
import { flowsOf, inCurrency, onlyMoves } from "./flows";

describe("onlyMoves", () => {
  const payment = (category: Category | null, amount = "-10.00", type: AccountType = "everyday") => ({
    category,
    amount,
    type,
  });

  it("is true only if the other account is looked at, too", () => {
    expect(onlyMoves(payment(null), "family", { type: "savings", isInScope: true })).toBe(true);
    expect(onlyMoves(payment("family_transfer"), "people", { type: "savings", isInScope: false })).toBe(false);
    expect(onlyMoves(payment("own_transfer"), "accounts", { type: "savings", isInScope: false })).toBe(false);
  });

  it("counts what goes into the pension once, as money out", () => {
    expect(onlyMoves(payment("own_transfer"), "family", { type: "pension", isInScope: true })).toBe(false);
    const received = payment("own_transfer", "10.00", "pension");
    expect(onlyMoves(received, "family", { type: "everyday", isInScope: true })).toBe(true);
  });

  it("leaves out what a loan's account lists, as it is paid from another", () => {
    const interest = payment("loan_interest", "-300.00", "mortgage");
    const scopes = ["accounts", "people", "family"] as const;
    expect(scopes.map((scope) => onlyMoves(interest, scope))).toEqual([false, true, true]);
    const paid = payment("loan_payment", "-1000.00");
    expect(onlyMoves(paid, "family", { type: "mortgage", isInScope: true })).toBe(false);
  });

  it.each([
    ["groceries", "-10.00", "everyday", { accounts: false, people: false, family: false }],
    [null, "-10.00", "everyday", { accounts: false, people: false, family: false }],
    ["own_transfer", "-10.00", "everyday", { accounts: false, people: true, family: true }],
    ["family_transfer", "10.00", "everyday", { accounts: false, people: false, family: true }],
    // The bill of a card that isn't in Pica, and the payment of one that is.
    ["card_settlement", "-10.00", "everyday", { accounts: false, people: false, family: false }],
    ["card_settlement", "10.00", "card", { accounts: false, people: true, family: true }],
  ] as const)("goes by the category %s of %s on an account of type %s if the other side is unknown", (...row) => {
    const [category, amount, type, moves] = row;
    const own = payment(category, amount, type);
    expect({
      accounts: onlyMoves(own, "accounts"),
      people: onlyMoves(own, "people"),
      family: onlyMoves(own, "family"),
    }).toEqual(moves);
  });
});

describe("flowsOf", () => {
  const rates = [
    { day: "2026-11-06", perEuro: { CHF: "0.90" } },
    { day: "2026-11-09", perEuro: { CHF: "1.00" } },
  ];

  it("adds up in, out and both, each payment with the rate of its day or the last one before", () => {
    const payments = [
      { day: "2026-11-05", currency: "CHF", sum: "100.00" },
      // A Sunday.
      { day: "2026-11-08", currency: "EUR", sum: "10.00" },
      { day: "2026-11-09", currency: "EUR", sum: "-10.00" },
    ];
    expect(flowsOf(inCurrency(payments, "CHF", rates), "CHF")).toEqual({
      currency: "CHF",
      in: {
        converted: "109.00",
        sums: [
          { currency: "CHF", sum: "100.00" },
          { currency: "EUR", sum: "10.00" },
        ],
      },
      out: { converted: "-10.00", sums: [{ currency: "EUR", sum: "-10.00" }] },
      both: {
        converted: "99.00",
        sums: [
          { currency: "CHF", sum: "100.00" },
          { currency: "EUR", sum: "0.00" },
        ],
      },
    });
  });

  it("converts nothing where a rate is missing, but still the rest", () => {
    const payments = [
      { day: "2026-11-05", currency: "EUR", sum: "10.00" },
      { day: "2026-11-05", currency: "CHF", sum: "-1.00" },
    ];
    const { in: income, out, both } = flowsOf(inCurrency(payments, "CHF", rates), "CHF");
    expect([income.converted, out.converted, both.converted]).toEqual([null, "-1.00", null]);
  });

  it("is zero without payments", () => {
    expect(flowsOf([], "EUR").both).toEqual({ converted: "0.00", sums: [] });
  });
});
