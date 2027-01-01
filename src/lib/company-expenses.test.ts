import { expect, it } from "vitest";
import { asTable, expensesByMonth, possibleSalaries } from "./company-expenses";

let count = 0;
const paid = (
  day: string,
  amount: string,
  { currency = "CHF", isRepaid = false, salaryDay = null as string | null } = {},
) => ({
  id: String(count++).padStart(3, "0"),
  day,
  amount,
  currency,
  isRepaid: isRepaid || salaryDay !== null,
  salaryDay,
});
const chf = (sum: string) => [{ currency: "CHF", sum }];
/** Each month with what is open. */
const openOf = (payments: ReturnType<typeof paid>[]) =>
  Object.fromEntries(expensesByMonth(payments).months.map(({ month, open }) => [month, open]));

it("lists each month's expenses, the newest month first, and what is open", () => {
  const { months, open, repayments } = expensesByMonth([
    paid("2026-11-12", "-320.00"),
    paid("2026-10-07", "-64.00"),
    paid("2026-10-06", "-180.00"),
  ]);
  expect(
    months.map(({ month, expenses, open: ofMonth }) => [month, expenses.map(({ amount }) => amount), ofMonth]),
  ).toEqual([
    ["2026-11", ["-320.00"], chf("320.00")],
    ["2026-10", ["-180.00", "-64.00"], chf("244.00")],
  ]);
  expect(open).toEqual(chf("564.00"));
  expect(repayments).toEqual([]);
});

it("finds the month a repayment is for by its exact sum", () => {
  const october = [paid("2026-10-06", "-180.00"), paid("2026-10-07", "-64.00")];
  const november = paid("2026-11-12", "-320.00");
  const { months, repayments, open } = expensesByMonth([...october, november, paid("2026-11-20", "244.00")]);
  expect(repayments).toMatchObject([{ amount: "244.00", month: "2026-10" }]);
  expect(months[1]?.expenses.map(({ repaidOn }) => repaidOn)).toEqual(["2026-11-20", "2026-11-20"]);
  expect(open).toEqual(chf("320.00"));
});

it("doesn't guess if the sum, the currency or the order of days is another", () => {
  for (const other of [
    paid("2026-11-20", "63.95"),
    paid("2026-11-20", "64.00", { currency: "EUR" }),
    paid("2026-10-06", "64.00"),
  ]) {
    const { repayments, open } = expensesByMonth([paid("2026-10-07", "-64.00"), other]);
    expect(repayments).toMatchObject([{ month: null }]);
    expect(open).toEqual(chf("64.00"));
  }
});

it("uses a repayment once, for the oldest month with its sum", () => {
  const payments = [paid("2026-09-01", "-50.00"), paid("2026-10-01", "-50.00"), paid("2026-11-01", "50.00")];
  expect(openOf(payments)).toEqual({ "2026-09": [], "2026-10": chf("50.00") });
  expect(openOf([...payments, paid("2026-11-02", "50.00")])).toEqual({ "2026-09": [], "2026-10": [] });
});

it("keeps currencies apart, also in one month", () => {
  const payments = [
    paid("2026-10-01", "-50.00"),
    paid("2026-10-02", "-20.00", { currency: "EUR" }),
    paid("2026-11-01", "50.00"),
  ];
  expect(openOf(payments)).toEqual({ "2026-10": [{ currency: "EUR", sum: "20.00" }] });
});

it("counts what somebody said was paid back, and what came later in the month is open", () => {
  const byHand = paid("2026-10-01", "-50.00", { isRepaid: true });
  expect(openOf([byHand])).toEqual({ "2026-10": [] });
  const payments = [byHand, paid("2026-10-30", "-8.00")];
  expect(openOf(payments)).toEqual({ "2026-10": chf("8.00") });
  expect(openOf([...payments, paid("2026-11-20", "8.00")])).toEqual({ "2026-10": [] });
  // Its repayment came into Pica only afterwards.
  expect(expensesByMonth([byHand, paid("2026-10-20", "50.00")]).repayments).toMatchObject([{ month: "2026-10" }]);
});

it("shows the salary's day, and no other repayment for the same expenses", () => {
  const withSalary = paid("2026-10-01", "-50.00", { salaryDay: "2026-10-25" });
  const { months, repayments } = expensesByMonth([withSalary, paid("2026-11-20", "50.00")]);
  expect(months).toMatchObject([{ open: [], expenses: [{ repaidOn: "2026-10-25" }] }]);
  expect(repayments).toMatchObject([{ month: null }]);
});

it("suggests the salaries of later months that are high enough, the next one first", () => {
  const salary = (day: string, left: string, currency = "CHF") => ({ id: day, day, left, currency });
  const open = [paid("2026-10-06", "-180.00"), paid("2026-10-26", "-64.00")];
  const salaries = [
    salary("2026-12-24", "5000.00"),
    salary("2026-10-31", "5000.00"),
    salary("2026-11-25", "244.00"),
    salary("2026-11-26", "243.95"),
    salary("2026-11-27", "5000.00", "EUR"),
  ];
  expect(possibleSalaries(open, salaries).map(({ id }) => id)).toEqual(["2026-11-25", "2026-12-24"]);
  expect(possibleSalaries([], salaries)).toEqual([]);
});

it("copies as a table, without formulas or cells that a text could add", () => {
  expect(
    asTable([
      ["06.10.2026", "=HYPERLINK(1)\tHotel", "180.00"],
      ["07.10.2026", " +41 Gasthof\nMuster", "64.00"],
    ]),
  ).toBe("06.10.2026\tHYPERLINK(1) Hotel\t180.00\n07.10.2026\t41 Gasthof Muster\t64.00");
});
