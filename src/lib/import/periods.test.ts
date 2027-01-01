import { describe, expect, it } from "vitest";
import { fit, type Period, gaps } from "./periods";

const period = (firstDay: string, lastDay: string, opening: string, closing: string): Period => ({
  firstDay,
  lastDay,
  opening,
  closing,
});
const NOVEMBER = period("2026-11-01", "2026-11-30", "100.00", "80.00");

describe("fit", () => {
  it.each([
    ["the first one", [], NOVEMBER],
    ["the next month", [NOVEMBER], period("2026-12-01", "2026-12-31", "80.00", "50.00")],
    ["the month before", [NOVEMBER], period("2026-10-01", "2026-10-31", "20.00", "100.00")],
    ["one that starts on the last day", [NOVEMBER], period("2026-11-30", "2026-12-31", "80.00", "50.00")],
    ["a later one after a gap", [NOVEMBER], period("2027-01-01", "2027-01-31", "5.00", "6.00")],
  ])("accepts %s", (_what, existing, statement) => {
    expect(fit(statement, existing)).toBe("fits");
  });

  it.each([
    ["duplicate", NOVEMBER],
    ["same_period_differs", { ...NOVEMBER, closing: "80.01" }],
    ["overlaps", period("2026-01-01", "2026-12-31", "100.00", "80.00")],
    ["overlaps", period("2026-11-10", "2026-11-10", "100.00", "80.00")],
    ["overlaps", period("2026-11-29", "2026-12-31", "80.00", "50.00")],
    ["does_not_continue", period("2026-12-01", "2026-12-31", "80.01", "50.00")],
    ["does_not_continue", period("2026-10-01", "2026-10-31", "20.00", "99.99")],
  ])("says %s", (answer, statement) => {
    expect(fit(statement, [NOVEMBER])).toBe(answer);
  });
});

describe("gaps", () => {
  const days = (firstDay: string, lastDay: string) => ({ firstDay, lastDay });

  it("are the days without a statement in between, in any order of import", () => {
    const november = days("2026-11-01", "2026-11-30");
    const august = days("2026-08-01", "2026-08-31");
    const january = days("2027-01-01", "2027-01-31");
    expect(gaps([november, january, august])).toEqual([
      days("2026-09-01", "2026-10-31"),
      days("2026-12-01", "2026-12-31"),
    ]);
  });

  it("aren't there if statements meet on a day, or for one or none", () => {
    expect(gaps([days("2026-10-01", "2026-10-31"), days("2026-10-31", "2026-11-30")])).toEqual([]);
    expect(gaps([days("2026-10-01", "2026-10-31")])).toEqual([]);
    expect(gaps([])).toEqual([]);
  });
});
