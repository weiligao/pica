import { expect, it } from "vitest";
import { byAge, inOrder, perMonth, type Scenario } from "./pensions";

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

it("compares each age to retire with the ordinary one, forecast by forecast", () => {
  const at = (years: number, pension: string | null, more: Partial<Parameters<typeof byAge>[0][number]> = {}) => ({
    ...{ ageMonths: years * 12, isRegularAge: years === 65, scenario: "expected" as Scenario, rate: "1" },
    ...{ pension, per: "year" as const, capital: "400000.00", ...more },
  });
  const ages = [
    at(70, null),
    at(67, "26400.00"),
    at(63, "22800.00"),
    at(65, "25200.00"),
    at(65, "24000.00", { rate: "0.5" }),
  ];
  const amounts = (...shown: Parameters<typeof byAge>) =>
    byAge(...shown).forecasts.map((forecast) => [
      forecast.rate,
      ...forecast.ages.map(({ ageMonths, amount, difference }) => [ageMonths / 12, amount, difference]),
    ]);
  expect(byAge(ages).of).toBe("pension");
  expect(amounts(ages)).toEqual([
    [
      "1",
      [63, BigInt(190_000), BigInt(-20_000)],
      [65, BigInt(210_000), BigInt(0)],
      [67, BigInt(220_000), BigInt(10_000)],
    ],
  ]);
  const capitals = [at(60, null, { capital: "1.00" }), at(62, null, { capital: "3.00" })];
  expect(byAge(capitals).of).toBe("capital");
  expect(amounts(capitals)).toEqual([["1", [60, BigInt(100), null], [62, BigInt(300), null]]]);
  expect(amounts([at(65, "1.00")])).toEqual([]);
});
