import { expect, it } from "vitest";
import type { Category } from "./categories";
import { notAmongCosts, paidNotices } from "./loan-payments";

const notice = (dueDay: string, amountDue: string | null = "4062.50", interest = "1562.50") => ({
  ...{ currency: "CHF", interest, amountDue, dueDay },
});
const payment = (id: string, day: string, amount: string, currency = "CHF") => ({ id, day, amount, currency });

it("finds the payment with the amount of a document, with repayment or only the interest", () => {
  const [september, december] = [notice("2026-09-30"), notice("2026-12-31")];
  const payments = [payment("a", "2026-09-30", "-4062.50"), payment("b", "2027-01-04", "-1562.50")];
  expect([...paidNotices(payments, [december, september])]).toEqual([
    ["a", september],
    ["b", december],
  ]);
});

it.each([
  ["another amount", payment("a", "2026-09-30", "-4062.55")],
  ["money that came in", payment("a", "2026-09-30", "4062.50")],
  ["another currency", payment("a", "2026-09-30", "-4062.50", "EUR")],
  ["long after", payment("a", "2026-10-15", "-4062.50")],
])("doesn't take %s", (_, one) => {
  expect(paidNotices([one], [notice("2026-09-30")]).size).toBe(0);
});

it("takes each document and each payment once, the nearest first", () => {
  const payments = [payment("late", "2026-10-02", "-4062.50"), payment("on time", "2026-09-30", "-4062.50")];
  const first = notice("2026-09-30");
  expect([...paidNotices(payments, [first])]).toEqual([["on time", first]]);
  const second = notice("2026-10-01");
  expect(new Set(paidNotices(payments, [first, second]).values())).toEqual(new Set([first, second]));
});

it("knows the loans whose interest isn't among regular costs, but guesses nothing", () => {
  const of = (accountId: string, ...args: Parameters<typeof notice>) => ({ accountId, ...notice(...args) });
  const [older, latest] = [of("a", "2026-09-30"), of("a", "2026-12-31")];
  const other = of("b", "2026-12-31", null, "700.00");
  const free = of("c", "2026-12-31", null, "0.00");
  const cost = (amount: string, category: Category | null) => ({ ...payment("x", "2026-12-31", amount), category });
  const notices = [latest, older, other, free];
  expect(notAmongCosts([cost("-50.00", "insurance")], notices)).toEqual([latest, other]);
  // Paid, whatever its category.
  expect(notAmongCosts([cost("-4062.50", null)], notices)).toEqual([other]);
  expect(notAmongCosts([cost("-700.00", "loan_interest")], notices)).toEqual([latest]);
  // For a loan, but nobody knows for which.
  expect(notAmongCosts([cost("-900.00", "loan_payment")], notices)).toEqual([]);
});
