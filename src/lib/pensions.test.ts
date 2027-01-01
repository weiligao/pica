import { expect, it } from "vitest";
import { inOrder, perMonth, type Scenario } from "./pensions";

it("shows a yearly pension a month, rounded to the cent", () => {
  expect(perMonth("25200.00", "year")).toBe("2100.00");
  expect(perMonth("10000.00", "year")).toBe("833.33");
  expect(perMonth("0.06", "year")).toBe("0.01");
  expect(perMonth("2100.50", "month")).toBe("2100.50");
});

it("lists forecasts by age, the most cautious first", () => {
  const at = (ageMonths: number, scenario: Scenario, rate: string | null = null) => ({ ageMonths, scenario, rate });
  const [late, high, low, ten, two, sure] = [
    ...[at(780, "guaranteed"), at(756, "high"), at(756, "low"), at(756, "expected", "10")],
    ...[at(756, "expected", "2"), at(756, "guaranteed")],
  ];
  expect(inOrder([late, high, low, ten, two, sure].flatMap((each) => each ?? []))).toEqual([
    ...[sure, two, ten, low, high, late],
  ]);
});
