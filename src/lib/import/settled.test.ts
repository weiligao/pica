import { describe, expect, it } from "vitest";
import { isListedAsMissing, isSettled, type Neighbor } from "./settled";

const month = (number: number, opening: string, closing: string, more: Partial<Neighbor> = {}): Neighbor => ({
  kind: "movements",
  firstDay: `2026-0${number}-01`,
  lastDay: `2026-0${number}-28`,
  ...{ opening, closing, isDoubted: false, ...more },
});
const asked = { ...month(5, "100.00", "80.00", { firstDay: "2026-05-01", lastDay: "2026-05-31" }), hasPayments: true };
const before = month(4, "90.00", "100.00", { lastDay: "2026-04-30" });
const after = month(6, "80.00", "70.00");

describe("isSettled", () => {
  it("after a gap, needs the next statement to start with the balance, or the one in between", () => {
    expect(isSettled("gap_before", asked, [])).toBe(false);
    expect(isSettled("gap_before", asked, [after])).toBe(true);
    expect(isSettled("gap_before", asked, [before])).toBe(true);
    expect(isSettled("gap_before", asked, [{ ...after, opening: "81.00" }])).toBe(false);
    expect(isSettled("gap_before", asked, [{ ...after, firstDay: "2026-06-05" }])).toBe(false);
  });

  it("without everything on the statement, needs both sides and payments", () => {
    expect(isSettled("unproven", asked, [after])).toBe(false);
    expect(isSettled("unproven", asked, [before])).toBe(false);
    expect(isSettled("unproven", asked, [before, after])).toBe(true);
    expect(isSettled("unproven", { ...asked, hasPayments: false }, [before, after])).toBe(false);
  });

  it("isn't proved by a statement that is in question itself, or doesn't print its opening balance", () => {
    expect(isSettled("gap_before", asked, [{ ...after, isDoubted: true }])).toBe(false);
    expect(isSettled("gap_before", asked, [{ ...after, opening: null }])).toBe(false);
  });

  it("never settles other questions, or those about a value or a debt", () => {
    expect(isSettled("unusual", asked, [before, after])).toBe(false);
    expect(isSettled("new_number", asked, [before, after])).toBe(false);
    expect(isSettled("unproven", { ...asked, kind: "loan" }, [before, after])).toBe(false);
  });
});

it("knows whether the statement before is listed as missing", () => {
  const range = { firstDay: "2026-03-01", lastDay: "2026-04-30", isOld: false };
  expect(isListedAsMissing(asked, [range])).toBe(true);
  expect(isListedAsMissing(asked, [{ ...range, isOld: true }])).toBe(false);
  expect(isListedAsMissing(asked, [{ ...range, lastDay: "2026-03-31" }])).toBe(false);
});
