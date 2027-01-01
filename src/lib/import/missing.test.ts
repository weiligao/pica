import { describe, expect, it } from "vitest";
import { coveredDays, missingRanges, missingStatements, type Days } from "./missing";

const days = (firstDay: string, lastDay: string): Days => ({ firstDay, lastDay });
const JAN = days("2025-01-01", "2025-01-31");
const FEB = days("2025-02-01", "2025-02-28");
const MAR = days("2025-03-01", "2025-03-31");
const APR = days("2025-04-01", "2025-04-30");
const missing = (periods: Days[], today: string) => missingStatements(periods, [], today);

describe("missingStatements", () => {
  it("finds a gap, and the next one 20 days after it ended", () => {
    expect(missing([JAN, MAR], "2025-05-19")).toEqual([FEB]);
    expect(missing([MAR, JAN], "2025-05-20")).toEqual([FEB, APR]);
  });

  it("finds nothing if all are there, or none", () => {
    expect(missing([], "2025-05-01")).toEqual([]);
    expect(missing([JAN, FEB, MAR], "2025-04-01")).toEqual([]);
    // Banks differ in whether a period starts on the day the last one ended.
    expect(missing([JAN, days("2025-01-31", "2025-02-28")], "2025-03-10")).toEqual([]);
  });

  it("expects one per quarter or year, if that is how they come", () => {
    expect(missing([days("2025-01-01", "2025-03-31")], "2025-08-01")).toEqual([days("2025-04-01", "2025-06-30")]);
    const year = days("2024-01-01", "2024-12-31");
    expect(missing([year], "2025-08-01")).toEqual([]);
    expect(missing([year], "2026-01-20")).toEqual([days("2025-01-01", "2025-12-31")]);
  });

  it("knows that a month may end on its last working day", () => {
    const friday = days("2025-11-01", "2025-11-28");
    const december = days("2025-12-01", "2025-12-31");
    expect(missing([friday], "2025-12-25")).toEqual([]);
    expect(missing([friday], "2026-01-20")).toEqual([december]);
    expect(missing([friday, december], "2025-12-31")).toEqual([]);
    expect(missing([friday, days("2025-11-29", "2025-12-31")], "2026-02-19")).toEqual([]);
    // One working day is left.
    const rest = days("2025-11-28", "2025-11-30");
    expect(missing([days("2025-11-01", "2025-11-27")], "2025-12-25")).toEqual([rest]);
  });

  it("knows that nothing is booked on the last day of the year", () => {
    expect(missing([days("2025-12-01", "2025-12-30")], "2026-01-25")).toEqual([]);
  });

  it.each([
    [[days("2025-02-03", "2025-02-03")]],
    [[days("2025-01-01", "2025-02-28"), MAR, days("2025-04-01", "2025-10-31"), days("2025-11-01", "2026-01-31")]],
  ])("expects one a year if they come only now and then", (periods) => {
    const last = periods.at(-1)?.lastDay ?? "";
    const after = (count: number) => new Date(Date.parse(last) + count * 86_400_000).toISOString().slice(0, 10);
    expect(missing(periods, after(300))).toEqual([]);
    expect(missing(periods, after(400))).toHaveLength(1);
  });

  it("follows card bills that end within a month", () => {
    const bills = [
      days("2025-01-15", "2025-02-16"),
      days("2025-02-17", "2025-03-16"),
      days("2025-05-15", "2025-06-14"),
    ];
    const gap = [days("2025-03-17", "2025-04-16"), days("2025-04-17", "2025-05-14")];
    expect(missing(bills, "2025-08-02")).toEqual(gap);
    expect(missing(bills, "2025-08-03")).toEqual([...gap, days("2025-06-15", "2025-07-14")]);
    const winter = [days("2025-11-15", "2025-12-14"), days("2025-12-15", "2026-01-14")];
    expect(missing(winter, "2026-03-06")).toEqual([days("2026-01-15", "2026-02-14")]);
    // A start on the 30th is cut short in February.
    const late = [days("2024-10-30", "2024-11-28"), days("2024-11-29", "2024-12-29"), days("2024-12-30", "2025-01-29")];
    expect(missing(late, "2025-03-19")).toEqual([days("2025-01-30", "2025-02-27")]);
  });

  it("leaves out what somebody said doesn't exist, and only that", () => {
    const periods = [JAN, MAR];
    expect(missingStatements(periods, [FEB], "2025-06-25")).toEqual([APR, days("2025-05-01", "2025-05-31")]);
    const noMore = { firstDay: "2025-04-01", lastDay: null };
    expect(missingStatements(periods, [noMore], "2026-06-25")).toEqual([FEB]);
    // One came after all.
    const may = days("2025-05-01", "2025-05-31");
    expect(missingStatements([...periods, may], [noMore], "2025-07-25")).toEqual([
      FEB,
      APR,
      days("2025-06-01", "2025-06-30"),
    ]);
  });
});

it("joins what follows each other, and knows what is last and what is old", () => {
  const MAY = days("2025-05-01", "2025-05-31");
  expect(missingRanges([JAN, APR], [], "2025-06-25")).toEqual([
    { firstDay: "2025-02-01", lastDay: "2025-03-31", count: 2, isLast: false, isOld: false },
    { ...MAY, count: 1, isLast: true, isOld: false },
  ]);
  const noMore = { firstDay: "2025-05-01", lastDay: null };
  expect(missingRanges([JAN, APR], [noMore], "2026-03-31")).toMatchObject([{ isOld: false }]);
  expect(missingRanges([JAN, APR], [noMore], "2026-04-01")).toMatchObject([{ isOld: true }]);
});

describe("coveredDays", () => {
  const on = (lastDay: string) => ({ kind: "holdings", firstDay: lastDay, lastDay }) as const;
  const missingDays = (statements: Parameters<typeof coveredDays>[0], today: string) =>
    missingStatements(coveredDays(statements), [], today);

  it("learns from the days between depot statements how often one comes", () => {
    const quarters = [on("2025-03-31"), on("2025-06-30"), on("2025-12-31")];
    expect(missingDays(quarters, "2026-01-31")).toEqual([days("2025-07-01", "2025-09-30")]);
    expect(missingDays(quarters, "2026-04-30")).toHaveLength(2);
    expect(missingDays([on("2025-01-31"), on("2025-02-28")], "2025-04-20")).toEqual([MAR]);
  });

  it("expects one a year without a pattern", () => {
    expect(missingDays([on("2025-12-31")], "2027-01-10")).toEqual([]);
    expect(missingDays([on("2025-12-31")], "2027-01-31")).toEqual([days("2026-01-01", "2026-12-31")]);
  });

  it("goes on from the payments of an account that was invested later", () => {
    const before = { kind: "movements", ...JAN } as const;
    expect(missingDays([before, on("2025-01-31"), on("2025-02-28"), on("2025-03-31")], "2025-04-15")).toEqual([]);
    expect(coveredDays([on("2025-02-28"), before, on("2025-01-31")])).toEqual([JAN, FEB]);
  });
});
