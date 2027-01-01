import { describe, expect, it } from "vitest";
import { expectedRepayments, repaidSoFar, typedFigure, yearly, type Plan } from "./amortization";
import { fromCents } from "./import/amounts";

const PLAN: Plan = { firstDay: "2026-03-31", lastDay: "2027-12-31", every: "quarter", amount: "2500.00", rate: null };
const FROM = { lastDay: "2026-08-10", closing: "-500000.00", repayment: null, dueDay: null };
const run = (plans: Plan[], from: Parameters<typeof expectedRepayments>[0] = FROM) =>
  expectedRepayments(from, plans).map(({ day, repaid, debt }) => [day, fromCents(repaid), fromCents(debt)]);

describe("expectedRepayments", () => {
  it("goes on from the latest statement to the plan's end, on the last day of each month it started on", () => {
    expect(run([PLAN]).map(([day, , debt]) => [day, debt])).toEqual([
      ["2026-09-30", "497500.00"],
      ["2026-12-31", "495000.00"],
      ["2027-03-31", "492500.00"],
      ["2027-06-30", "490000.00"],
      ["2027-09-30", "487500.00"],
      ["2027-12-31", "485000.00"],
    ]);
    expect(run([])).toEqual([]);
  });

  it("keeps the day of the month, where there is one", () => {
    const plan: Plan = { ...PLAN, firstDay: "2026-08-30", lastDay: "2027-03-31", every: "month" };
    expect(run([plan]).map(([day]) => day?.slice(5))).toEqual([
      "08-30",
      "09-30",
      "10-30",
      "11-30",
      "12-30",
      "01-30",
      "02-28",
      "03-30",
    ]);
  });

  it("pays back more with each payment that includes interest", () => {
    const plan: Plan = { ...PLAN, firstDay: "2026-08-31", lastDay: "2026-10-31", every: "month", rate: "3.00" };
    expect(run([{ ...plan, amount: "1500" }])).toEqual([
      ["2026-08-31", "250.00", "499750.00"],
      ["2026-09-30", "250.62", "499499.38"],
      ["2026-10-31", "251.25", "499248.13"],
    ]);
    // Not even the interest.
    expect(run([{ ...plan, amount: "1000" }]).at(-1)).toEqual(["2026-10-31", "0.00", "500000.00"]);
  });

  it("ends when nothing is owed, or after 30 years", () => {
    const open: Plan = { ...PLAN, lastDay: null };
    expect(run([open], { ...FROM, closing: "-4000.00" })).toEqual([
      ["2026-09-30", "2500.00", "1500.00"],
      ["2026-12-31", "1500.00", "0.00"],
    ]);
    expect(run([open], { ...FROM, closing: "0.00" })).toEqual([]);
    expect(run([{ ...open, amount: "1.00" }]).at(-1)?.[0]).toBe("2056-06-30");
  });

  it("follows a changed plan from its first payment", () => {
    const changed: Plan = { ...PLAN, firstDay: "2026-12-31", every: "year", amount: "5000.00" };
    expect(run([changed, PLAN]).map(([day, repaid]) => [day, repaid])).toEqual([
      ["2026-09-30", "2500.00"],
      ["2026-12-31", "5000.00"],
      ["2027-12-31", "5000.00"],
    ]);
  });

  it("still expects a payment on the day of a notice that asks for it", () => {
    const notice = { ...FROM, lastDay: "2026-09-30" };
    expect(run([PLAN], notice)[0]?.[0]).toBe("2026-12-31");
    expect(run([PLAN], { ...notice, repayment: "2500.00" })[0]?.[0]).toBe("2026-09-30");
    const late = { ...notice, lastDay: "2026-10-20", repayment: "2500.00", dueDay: "2026-09-30" };
    expect(run([PLAN], late)[0]?.[0]).toBe("2026-09-30");
    const early = { ...notice, lastDay: "2026-08-30", repayment: "2500.00", dueDay: "2026-09-30" };
    expect(run([PLAN], early)[0]?.[0]).toBe("2026-09-30");
  });
});

it("yearly keeps the last one of each year", () => {
  expect(yearly(expectedRepayments(FROM, [PLAN])).map(({ day }) => day)).toEqual(["2026-12-31", "2027-12-31"]);
});

describe("repaidSoFar", () => {
  const on = (lastDay: string, closing: string, opening: string | null = null, firstDay = lastDay) => ({
    ...{ firstDay, lastDay, opening, closing },
  });

  it("adds up what the debt went down by, and lists every change, the latest first", () => {
    const all = [on("2026-06-30", "-95.00"), on("2025-12-31", "-90.00"), on("2024-12-31", "-100.00")];
    expect(repaidSoFar([...all, on("2026-12-31", "-95.00")])).toEqual({
      since: "2024-12-31",
      total: "10.00",
      changes: [
        { from: "2025-12-31", to: "2026-06-30", repaid: "-5.00" },
        { from: "2024-12-31", to: "2025-12-31", repaid: "10.00" },
      ],
    });
  });

  it("starts with the first statement's opening balance, and needs two", () => {
    expect(repaidSoFar([on("2025-12-31", "-90.00", "-100.00", "2025-01-01")])).toMatchObject({
      since: "2025-01-01",
      total: "10.00",
    });
    expect([repaidSoFar([]), repaidSoFar([on("2025-12-31", "-90.00")])]).toEqual([null, null]);
  });
});

it("typedFigure takes Swiss and German ways to write one, and nothing unclear", () => {
  const amounts = ["2'500.00", "1 250", "2500,5", "1.234,50", "1.234.567,00"].map((typed) => typedFigure(typed, 2));
  expect(amounts).toEqual(["2500.00", "1250", "2500.5", "1234.50", "1234567.00"]);
  expect(["", "viel", "-5", "1.234", "1,2,3"].map((typed) => typedFigure(typed, 2))).toEqual(Array(5).fill(null));
  expect(typedFigure("1.125", 6)).toBe("1.125");
});
