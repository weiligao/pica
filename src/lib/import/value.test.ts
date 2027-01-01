import { describe, expect, it } from "vitest";
import { countMissingFigures, printsName, valueProblems, valueReading, worthOn, type ValueReading } from "./value";
import type { ExpectedPension } from "./pensions";

const READING: ValueReading = {
  file: { id: "file:///a", name: "a.pdf" },
  bank: "Musterkasse",
  account_numbers: ["123.4567"],
  account_last_digits: null,
  account_type: "pension_fund",
  currency: "CHF",
  holder_name: "Anna Muster",
  date: "2027-01-01",
  value: "85000",
  surplus: null,
  paid_in: null,
  allowances: null,
  interest: null,
};
const AT_65: ExpectedPension = {
  ...{ age_years: 65, age_months: 0, is_regular_age: true, scenario: "expected", rate: "1.50" },
  ...{ pension: "25200", per: "year", capital: null },
};
const problemsOf = (values: Partial<ValueReading>, today = "2027-01-01") =>
  valueProblems({ ...READING, ...values }, today);

describe("valueProblems", () => {
  it("accepts a number, its last digits, or only a name", () => {
    expect(problemsOf({ expected_pensions: [AT_65, { ...AT_65, age_months: 3, is_regular_age: false }] })).toEqual([]);
    const others: ExpectedPension[] = [
      { ...AT_65, rate: "2" },
      { ...AT_65, scenario: "guaranteed" },
    ];
    expect(problemsOf({ expected_pensions: [AT_65, ...others] })).toEqual([]);
    expect(problemsOf({ account_numbers: [], account_last_digits: "1234" })).toEqual([]);
    expect(problemsOf({ account_numbers: [] })).toEqual([]);
  });

  it.each<[string, Partial<ValueReading>, RegExp]>([
    ["no number and no name", { account_numbers: [], holder_name: " " }, /holder's name/],
    ["a number twice over", { account_last_digits: "1234" }, /^Give either/],
    ["an AHV number", { account_numbers: ["756.0000.0000.00"] }, /^An AHV/],
    ["a German social security number", { account_numbers: ["00 000000 A 000"] }, /^An AHV/],
    ["a day in the future", { date: "2027-01-03" }, /future/],
    ["a surplus of a pension fund", { surplus: "200" }, /surplus/],
    ["an age without a figure", { expected_pensions: [{ ...AT_65, pension: null }] }, /needs a pension or a capital/],
    ["a forecast twice", { expected_pensions: [AT_65, { ...AT_65, rate: "1.5", capital: "1" }] }, /each forecast/],
  ])("refuses %s", (_what, values, problem) => {
    expect(problemsOf(values)).toEqual([expect.stringMatching(problem)]);
  });

  it("takes no value below zero", () => {
    expect(valueReading.safeParse({ ...READING, value: "-1.00" }).success).toBe(false);
    expect(valueReading.safeParse(READING).success).toBe(true);
  });
});

it("adds a surplus printed apart to the value", () => {
  expect(worthOn({ value: "12300", surplus: "200.50" })).toBe("12500.50");
  expect(worthOn({ value: "85000.00", surplus: null })).toBe("85000.00");
});

it("finds figures only as printed, and doesn't look for zero", () => {
  expect(countMissingFigures(["85000", "1050.00", "0.00", null], "85'000 and 1'050.00")).toBe(0);
  expect(countMissingFigures(["85000.00", "1050", "65"], "85'000 and 1'050.00 at 650")).toBe(3);
});

it("finds a name whatever its order and accents", () => {
  expect(printsName("René Muster", "Herr\nMUSTER Rene\nMusterstrasse 1")).toBe(true);
  expect(printsName("René Muster", "Renée Muster")).toBe(false);
});
