import { describe, expect, it } from "vitest";
import {
  expectedRepayments,
  leadsTo,
  repaidSoFar,
  sinceStatement,
  typedFigure,
  yearly,
  type Debt,
  type Extra,
  type Plan,
} from "./amortization";
import { fromCents } from "./import/amounts";

const PLAN: Plan = { firstDay: "2026-03-31", lastDay: "2027-12-31", every: "quarter", amount: "2500.00", rate: null };
const FROM = { lastDay: "2026-08-10", closing: "-500000.00", repayment: null, dueDay: null };
const run = (plans: Plan[], from: Parameters<typeof expectedRepayments>[0] = FROM, extras: Extra[] = []) =>
  expectedRepayments(from, plans, extras).map(({ day, repaid, debt }) => [day, fromCents(repaid), fromCents(debt)]);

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

  it("counts single repayments next to the plan, those on its day together", () => {
    const extras = [
      { day: "2026-12-31", amount: "10000" },
      { day: "2026-10-15", amount: "20000" },
      { day: "2026-08-01", amount: "1000" },
    ];
    expect(run([{ ...PLAN, lastDay: "2026-12-31" }], FROM, extras)).toEqual([
      ["2026-09-30", "2500.00", "497500.00"],
      ["2026-10-15", "20000.00", "477500.00"],
      ["2026-12-31", "12500.00", "465000.00"],
    ]);
    expect(run([], FROM, extras)).toHaveLength(2);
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

describe("leadsTo with single repayments", () => {
  const LUMP = { day: "2026-10-15", amount: "20000.00" };
  const is = (closing: string, before = {}, plans: Plan[] = [], lastDay = "2026-12-10") =>
    leadsTo({ ...FROM, lastDay, closing }, [{ ...FROM, ...before }], plans, [LUMP]);

  it("expects one once it is due, with some days to book it", () => {
    expect([is("-480000.00"), is("-500000.00")]).toEqual([true, false]);
    expect([is("-480000.00", {}, [], "2026-10-15"), is("-500000.00", {}, [], "2026-10-15")]).toEqual([true, true]);
    expect([is("-480000.00", {}, [], "2026-10-10"), is("-500000.00", {}, [], "2026-10-10")]).toEqual([false, true]);
  });

  it("adds it to the plan's payments", () => {
    expect([is("-477500.00", {}, [PLAN]), is("-480000.00", {}, [PLAN])]).toEqual([true, false]);
  });

  it("adds it to what the statement before asked for, unless that included it", () => {
    const asked = (repayment: string, dueDay: string) => ({ lastDay: "2026-09-20", repayment, dueDay });
    expect(is("-477500.00", asked("2500.00", "2026-09-30"))).toBe(true);
    expect(is("-480000.00", asked("2500.00", "2026-09-30"))).toBe(false);
    expect(is("-477500.00", asked("2500.00", "2026-10-15"))).toBe(true);
    expect(is("-480000.00", asked("20000.00", "2026-10-12"))).toBe(true);
    expect(is("-477500.00", asked("22500.00", "2026-10-15"))).toBe(true);
  });
});

describe("a single repayment some days before a notice that asks for another", () => {
  const LUMP = { day: "2026-12-28", amount: "20000.00" };
  const notice = (day: string, closing: string) => ({ lastDay: day, closing, repayment: "2500.00", dueDay: day });
  const before = notice("2026-09-30", "-500000.00");
  const [paid, unpaid] = [notice("2026-12-31", "-477500.00"), notice("2026-12-31", "-497500.00")];
  const QUARTERLY: Plan = { ...PLAN, lastDay: null };

  it.each([
    ["no plan", []],
    ["a plan", [QUARTERLY]],
  ])("may be booked already or not, with %s", (_what, plans) => {
    const is = (statement: typeof paid) => leadsTo(statement, [before], plans, [LUMP]);
    expect([is(paid), is(unpaid), is(notice("2026-12-31", "-490000.00"))]).toEqual([true, true, false]);
  });

  it.each([
    ["no plan", []],
    ["a plan", [QUARTERLY]],
  ])("is expected by the next notice only if this one didn't have it yet, with %s", (_what, plans) => {
    const next = (last: typeof paid, closing: string) =>
      leadsTo(notice("2027-03-31", closing), [last, before], plans, [LUMP]);
    expect([next(paid, "-475000.00"), next(paid, "-455000.00")]).toEqual([true, false]);
    expect([next(unpaid, "-475000.00"), next(unpaid, "-495000.00")]).toEqual([true, false]);
  });

  it("is still to come only if it isn't in the debt yet", () => {
    const first = (latest: Debt, history: Debt[]) =>
      expectedRepayments(latest, [], [LUMP], history).map(({ debt }) => fromCents(debt));
    expect(first(paid, [before])).toEqual([]);
    expect(first(unpaid, [before])).toEqual(["477500.00"]);
    expect(first({ ...FROM, lastDay: "2026-12-31" }, [{ ...FROM, lastDay: "2026-10-31" }])).toEqual(["480000.00"]);
    // Nothing shows whether it was paid, unless the notice asks for it.
    expect(first(paid, [])).toEqual([]);
    expect(first({ ...unpaid, repayment: "20000.00" }, [])).toEqual(["477500.00"]);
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

it("tells what was due since the latest statement from what is next", () => {
  const repayment = (day: string) => ({ day, repaid: BigInt(250000), debt: BigInt(1) });
  const expected = ["2026-09-30", "2026-12-31", "2027-03-31"].map(repayment);
  expect(sinceStatement(expected, "2027-01-02")).toEqual({
    due: { repaid: BigInt(500000), firstDay: "2026-09-30", lastDay: "2026-12-31" },
    next: expected[2],
  });
  // Not over yet.
  expect(sinceStatement(expected, "2026-09-30")).toEqual({ due: undefined, next: expected[0] });
  expect(sinceStatement(expected, "2028-01-01").next).toBeUndefined();
});
