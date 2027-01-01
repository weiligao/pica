import { expect, it } from "vitest";
import { partOfDebt } from "./loans";

it.each([
  ["-500000.00", 1, 2, { amount: "250000.00", percent: "50" }],
  ["-100.00", 1, 3, { amount: "33.33", percent: "33.3" }],
  ["-100.00", 2, 3, { amount: "66.67", percent: "66.7" }],
  ["-100.00", 1, 1, { amount: "100.00", percent: "100" }],
  ["0.00", 1, 400, { amount: "0.00", percent: "0.3" }],
])("of %s, %i/%i is a part of the debt", (debt, numerator, denominator, part) => {
  expect(partOfDebt(debt, { numerator, denominator })).toEqual(part);
});
