import { describe, expect, it } from "vitest";
import type { Plan } from "@/lib/amortization";
import {
  checkLoan,
  checkLoans,
  countNotPrintedOf,
  isExpectedDebt,
  loanReading,
  loanToBePrinted,
  type LoanReading,
  type LoansReading,
} from "./loan";

const PART = { debt: "500000.00", rate: "1.25", days: 90, amount: "1562.50" };
const READING: LoanReading = {
  file: { id: "file:///a", name: "a.pdf" },
  bank: "Musterbank",
  account_numbers: ["CH00 0000 0000 0000 0999 1"],
  account_last_digits: null,
  account_type: "mortgage",
  currency: "CHF",
  holder_name: "Anna Muster",
  date: "2026-12-10",
  debt: "500000.00",
  rate: "1.25",
  rate_kind: "fixed",
  margin: null,
  interest: [PART],
  interest_from: "2026-10-01",
  interest_to: "2026-12-31",
  repayment: "2500.00",
  fees: null,
  amount_due: "4062.50",
  due_day: "2026-12-31",
  fixed_until: "2030-03-31",
  borrowers: [
    { name: "Anna Muster", share: "1/2" },
    { name: "Beat Muster", share: "1/2" },
  ],
};
const check = (values: Partial<LoanReading> = {}) => checkLoan({ ...READING, ...values }, "2026-12-15");
/** Only interest, so that nothing else has to add up. */
const ofInterest = (interest: LoanReading["interest"], values: Partial<LoanReading> = {}) =>
  check({ interest, repayment: null, amount_due: null, ...values });
const isRefused = { problems: [expect.any(String)] };

describe("checkLoan", () => {
  it("accepts a notice that adds up", () => {
    expect(loanReading.safeParse(READING).success).toBe(true);
    expect(check()).toMatchObject({ interest: "1562.50", isProven: true });
  });

  it.each([
    ["360 days", { days: 92, amount: "1597.20" }, "CHF"],
    ["365 days", { days: 92, amount: "1575.35" }, "CHF"],
    ["the cent, in euros", { days: 92, amount: "1575.34" }, "EUR"],
  ])("knows interest by a year of %s", (_what, part, currency) => {
    expect(ofInterest([{ ...PART, ...part }], { currency })).toMatchObject({ isProven: true });
  });

  it("allows half of a rate's last digit for rounding, and no more", () => {
    // At 1.2549%.
    const part = { ...PART, amount: "1568.60" };
    expect(ofInterest([part])).toMatchObject({ isProven: true });
    expect(ofInterest([{ ...part, amount: "1568.80" }])).toMatchObject(isRefused);
    expect(ofInterest([{ ...PART, rate: "1.2500", amount: "1568.60" }])).toMatchObject(isRefused);
  });

  it("adds up several parts, of which the last is for today's debt", () => {
    const before = { ...PART, debt: "600000", days: 30, amount: "625.00" };
    expect(ofInterest([before, { ...PART, days: 60, amount: "1041.65" }])).toEqual({
      interest: "1666.65",
      borrowers: expect.any(Array),
      isProven: true,
    });
    expect(ofInterest([PART, before])).toMatchObject({ isProven: false });
  });

  it.each<[string, Partial<LoanReading>]>([
    ["interest", { interest: [], repayment: null, amount_due: null }],
    ["rate", { interest: [{ ...PART, rate: null }] }],
    ["days", { interest: [{ ...PART, days: null }] }],
    ["amount due for its repayment", { amount_due: null }],
  ])("accepts a document without %s, but doesn't call it proven", (_what, values) => {
    expect(check(values)).toMatchObject({ isProven: false });
  });

  it.each<[string, Partial<LoanReading>, RegExp]>([
    ["the wrong interest", { interest: [{ ...PART, amount: "1652.50" }], amount_due: "4152.50" }, /Part 1/],
    ["an amount due that is another", { amount_due: "4062.55" }, /amount due/],
    ["fees that aren't in it", { fees: "5.00" }, /amount due/],
    ["a repayment of more than the debt", { repayment: "500001", amount_due: null }, /more than the debt/],
    ["a day to come", { date: "2026-12-17" }, /future/],
    ["interest that ends before it starts", { interest_to: "2026-09-30" }, /ends before/],
    ["no number", { account_numbers: [] }, /account numbers/],
    ["shares that are less than all", { borrowers: [{ name: "Anna", share: "50" }] }, /shares/],
    ["a share of nothing", { borrowers: [{ name: "Anna", share: "0/0" }] }, /shares/],
    [
      "a share for one only",
      {
        borrowers: [
          { name: "Anna", share: "1/1" },
          { name: "Beat", share: null },
        ],
      },
      /shares/,
    ],
  ])("refuses %s", (_what, values, problem) => {
    expect(check(values)).toEqual({ problems: [expect.stringMatching(problem)] });
  });

  it("rounds the amount due in francs to 5 centimes", () => {
    expect(check({ fees: "1.02", amount_due: "4063.50" })).toMatchObject({ isProven: true });
    expect(check({ fees: "1.02", amount_due: "4063.50", currency: "EUR" })).toMatchObject(isRefused);
  });

  it("keeps shares as fractions in lowest terms, also those in percent", () => {
    const borrowers = ["12.5", "50", "37.50"].map((share, i) => ({ name: `Person ${i}`, share }));
    expect(check({ borrowers })).toMatchObject({
      borrowers: [
        { share: { numerator: 1, denominator: 8 } },
        { share: { numerator: 1, denominator: 2 } },
        { share: { numerator: 3, denominator: 8 } },
      ],
    });
  });
});

describe("countNotPrintedOf", () => {
  const text =
    "Anna Muster 1/2, Beat Muster 1 / 2\n500'000.00 1.25 % 90 Tage 1'562.50\n2'500.00 4'062.50 am 31.12.2026";
  const count = (values: Partial<LoanReading>, names = ["Anna Muster"]) =>
    countNotPrintedOf(loanToBePrinted({ ...READING, ...values }), names, text);

  it("finds figures, fractions and names", () => {
    expect(count({}, ["Muster, Anna", "Beat Muster"])).toBe(0);
  });

  it.each<[string, Partial<LoanReading>, string[], number]>([
    ["a fraction", { borrowers: [{ name: "Anna", share: "1/3" }] }, [], 1],
    ["percent", { borrowers: [{ name: "Anna", share: "50" }] }, [], 1],
    ["a name", {}, ["Carla Muster"], 1],
    ["the days", { interest: [{ ...PART, days: 92 }] }, [], 1],
    ["the debt and fees", { debt: "490000.00", fees: "7.00" }, [], 2],
  ])("misses %s", (_what, values, names, missing) => {
    expect(count(values, names)).toBe(missing);
  });
});

describe("isExpectedDebt by a plan", () => {
  const PLAN = { firstDay: "2026-03-31", lastDay: null, every: "quarter", amount: "2500.00", rate: null } as const;
  const before = { lastDay: "2026-01-10", closing: "-500000.00", repayment: null, dueDay: null };
  const is = (lastDay: string, closing: string, plans: Plan[] = [PLAN], from: typeof before | Asked = before) =>
    isExpectedDebt({ lastDay, closing, repayment: null, dueDay: null }, [from], plans);
  type Asked = Omit<typeof before, "repayment" | "dueDay"> & { repayment: string; dueDay: string };

  it("is less all payments due since, also several", () => {
    expect([is("2026-12-10", "-492500.00"), is("2026-12-10", "-500000.00")]).toEqual([true, false]);
    // The last one may not be booked yet.
    expect([is("2026-12-31", "-492500.00"), is("2026-12-31", "-490000.00")]).toEqual([true, true]);
    expect(is("2027-01-10", "-492500.00")).toBe(false);
  });

  it("takes a payment due just before the statement before as booked or not", () => {
    const from = { ...before, lastDay: "2026-03-31" };
    expect(is("2026-05-10", "-500000.00", [PLAN], from)).toBe(true);
    expect(is("2026-05-10", "-497500.00", [PLAN], from)).toBe(true);
    expect(is("2026-05-10", "-495000.00", [PLAN], from)).toBe(false);
  });

  it("notices a missed repayment after a notice that asked for it on its own day", () => {
    const asked = { ...before, lastDay: "2026-09-30", repayment: "2500.00", dueDay: "2026-09-30" };
    expect(is("2026-12-31", "-500000.00", [PLAN], asked)).toBe(false);
    expect(is("2026-12-31", "-497500.00", [PLAN], asked)).toBe(true);
    // December's can be booked the same day.
    expect(is("2026-12-31", "-495000.00", [PLAN], asked)).toBe(true);
    expect(is("2026-12-31", "-492500.00", [PLAN], asked)).toBe(false);
  });

  it("notices one paid twice, if the next notice still asks for its own", () => {
    const asked = { ...before, lastDay: "2026-09-30", repayment: "2500.00", dueDay: "2026-09-30" };
    const next = { ...asked, lastDay: "2026-12-31", dueDay: "2026-12-31" };
    const of = (closing: string) => isExpectedDebt({ ...next, closing }, [asked], [PLAN]);
    expect([of("-500000.00"), of("-497500.00"), of("-495000.00")]).toEqual([false, true, false]);
  });

  it("counts more than what the statement before asked for, unless that was before the plan", () => {
    const asked = { ...before, repayment: "1000.00", dueDay: "2026-03-31" };
    expect(is("2026-05-10", "-497500.00", [PLAN], asked)).toBe(true);
    expect(is("2026-05-10", "-499000.00", [PLAN], asked)).toBe(false);
    expect(is("2026-05-10", "-496500.00", [PLAN], { ...asked, dueDay: "2026-01-31" })).toBe(true);
  });

  it("allows for how banks round interest, and no more", () => {
    const plan = { ...PLAN, every: "month", amount: "1500.00", rate: "3", lastDay: "2030-12-31" } as const;
    // 250.00 and 250.62 are paid back.
    expect(is("2026-05-10", "-499499.38", [plan])).toBe(true);
    expect(is("2026-05-10", "-499499.28", [plan])).toBe(true);
    expect(is("2026-05-10", "-499499.27", [plan])).toBe(false);
  });

  it("goes by the statement before while no payment of the plan is due", () => {
    expect([is("2026-02-10", "-500000.00"), is("2026-02-10", "-497500.00")]).toEqual([true, false]);
  });
});

it("only a loan with SARON has a margin, and it has to be printed", () => {
  const saron = { rate_kind: "saron", margin: "0.85", fixed_until: null } as const;
  expect(check(saron)).toMatchObject({ isProven: true });
  expect(check({ ...saron, rate_kind: "fixed" })).toMatchObject(isRefused);
  expect(check({ ...saron, rate_kind: null })).toMatchObject(isRefused);
  expect(loanToBePrinted({ ...READING, ...saron }).figures).toContain("0.85");
});

it("only a fixed rate has an end", () => {
  expect(check({ rate_kind: "saron" })).toMatchObject(isRefused);
  expect(check({ rate_kind: "variable" })).toMatchObject(isRefused);
  expect(check({ rate_kind: null })).toMatchObject({ isProven: true });
});

describe("isExpectedDebt", () => {
  const before = { lastDay: "2026-09-10", closing: "-500000.00", repayment: "2500.00", dueDay: "2026-09-30" };
  const is = (lastDay: string, closing: string, existing = [before]) =>
    isExpectedDebt({ lastDay, closing, repayment: null, dueDay: null }, existing);

  it("is the same, less the repayment due since", () => {
    expect(is("2026-12-10", "-497500.00")).toBe(true);
    expect(is("2026-12-10", "-500000.00")).toBe(false);
    expect(is("2026-12-10", "-490000.00")).toBe(false);
  });

  it("counts a repayment only once it is due, with some days to book it", () => {
    expect(is("2026-09-20", "-500000.00")).toBe(true);
    expect(is("2026-09-20", "-497500.00")).toBe(false);
    expect([is("2026-09-30", "-500000.00"), is("2026-09-30", "-497500.00")]).toEqual([true, true]);
  });

  it("goes by the latest before, whatever its order, and expects nothing of the first", () => {
    const first = { ...before, lastDay: "2026-06-10", closing: "-900000.00" };
    expect(is("2026-12-10", "-497500.00", [before, first])).toBe(true);
    expect(is("2026-09-10", "-1.00")).toBe(true);
  });
});

describe("checkLoans", () => {
  const { file, bank, currency, holder_name, date, ...first } = { ...READING, amount_due: null };
  const second = { ...first, account_numbers: ["CH00 0000 0000 0000 0999 4"] };
  const both: LoansReading = {
    ...{ file, bank, currency, holder_name, date, total_debt: "1000000.00", total_amount_due: "8125.00" },
    loans: [first, second],
  };
  const checkBoth = (values: Partial<LoansReading> = {}) => checkLoans({ ...both, ...values }, "2026-12-15");

  it("takes what each has to pay as proven by the total", () => {
    expect(checkBoth()).toMatchObject({ loans: [{ checked: { isProven: true } }, { checked: { isProven: true } }] });
    expect(checkBoth({ total_amount_due: null })).toMatchObject({
      loans: [{ checked: { isProven: false } }, { checked: { isProven: false } }],
    });
  });

  it("refuses totals that aren't the sum", () => {
    expect(checkBoth({ total_debt: "500000.00" })).toMatchObject(isRefused);
    expect(checkBoth({ total_amount_due: "4062.50" })).toMatchObject(isRefused);
  });

  it("says which loan is wrong", () => {
    expect(checkBoth({ loans: [first, { ...second, amount_due: "1.00" }] })).toEqual({
      problems: [expect.stringMatching(/^Loan 2: /)],
    });
  });

  it.each([
    ["the same number, written differently", { account_numbers: ["CH0000000000000009991"] }],
    ["the last digits of the other's number", { account_numbers: [], account_last_digits: "9991" }],
  ])("refuses two loans with %s", (_what, values) => {
    expect(checkBoth({ loans: [first, { ...second, ...values }] })).toMatchObject(isRefused);
  });
});
