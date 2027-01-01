import { expect, it } from "vitest";
import { isReached } from "./balance-alerts";

const latest = { balance: "1999.95", balanceDay: "2026-11-30", seenDay: null };
const below = { ...latest, side: "below", amount: "2000.00" } as const;

it("is reached only past the limit, on its side", () => {
  expect(isReached(below)).toBe(true);
  expect(isReached({ ...below, balance: "2000.00" })).toBe(false);
  expect(isReached({ ...below, balance: "10000.00" })).toBe(false);
  expect(isReached({ ...below, side: "above" })).toBe(false);
  expect(isReached({ ...below, side: "above", balance: "2000.05" })).toBe(true);
  expect(isReached({ ...below, balance: "-500.05", amount: "-500.00" })).toBe(true);
});

it("needs a balance, and one that is newer than what somebody looked at", () => {
  expect(isReached({ ...below, balance: null, balanceDay: null })).toBe(false);
  expect(isReached({ ...below, seenDay: "2026-11-30" })).toBe(false);
  expect(isReached({ ...below, seenDay: "2026-10-31" })).toBe(true);
});
