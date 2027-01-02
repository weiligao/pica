import { expect, it } from "vitest";
import { paidNotices } from "./loan-payments";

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
