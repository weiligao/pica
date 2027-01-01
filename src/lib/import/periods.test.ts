import { describe, expect, it } from "vitest";
import { fit, fitDay, isUnusual, type DayValue, type Period } from "./periods";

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

const held = (lastDay: string, closing: string): DayValue => ({ kind: "holdings", lastDay, closing });

describe("fitDay", () => {
  const value = held("2026-11-30", "80.00");
  it("accepts a day once, and only with one value, whatever kind of statement says it", () => {
    expect(fitDay(value, [held("2026-10-31", "50.00")])).toBe("fits");
    expect(fitDay(value, [value])).toBe("duplicate");
    expect(fitDay(value, [held("2026-11-30", "80.01")])).toBe("same_period_differs");
    expect(fitDay(value, [{ ...value, kind: "movements" }])).toBe("fits");
    expect(fitDay(value, [{ ...value, kind: "movements", closing: "80.01" }])).toBe("same_period_differs");
  });
});

describe("isUnusual", () => {
  const before = [held("2026-10-31", "100.00"), held("2026-09-30", "10.00"), held("2026-12-31", "10.00")];
  it.each([
    ["150.00", false],
    ["150.01", true],
    ["50.00", false],
    ["49.99", true],
    ["0.00", true],
  ])("compares with the statement before: %s", (closing, expected) => {
    expect(isUnusual(held("2026-11-30", closing), before)).toBe(expected);
  });

  it("has nothing to compare the first one with, unless nothing is left", () => {
    expect(isUnusual(held("2026-11-30", "5.00"), [])).toBe(false);
    expect(isUnusual(held("2026-11-30", "0.00"), [])).toBe(true);
  });
});
