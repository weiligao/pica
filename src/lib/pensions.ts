import { fromCents, toCents } from "./import/amounts";

/** What a pension is printed for. */
export type PensionPer = "month" | "year";

/** What a forecast assumes, in the order shown. `expected`: the document doesn't say, as if there is only one. */
export const SCENARIOS = ["guaranteed", "expected", "low", "medium", "high"] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** By age, then from the most cautious forecast to the most optimistic one. */
export const inOrder = <E extends { ageMonths: number; scenario: Scenario; rate: string | null }>(expected: E[]): E[] =>
  [...expected].sort(
    (a, b) =>
      a.ageMonths - b.ageMonths ||
      SCENARIOS.indexOf(a.scenario) - SCENARIOS.indexOf(b.scenario) ||
      Number(a.rate) - Number(b.rate),
  );

/** A pension a month, rounded to the cent. */
export function perMonth(pension: string, per: PensionPer): string {
  const cents = toCents(pension);
  return per === "month" ? pension : fromCents((cents * BigInt(2) + BigInt(12)) / BigInt(24));
}

interface Expected {
  ageMonths: number;
  isRegularAge: boolean;
  scenario: Scenario;
  rate: string | null;
  pension: string | null;
  per: PensionPer | null;
  capital: string | null;
}

/**
 * One line of forecasts over the ages to retire at, for a chart: pensions a month, or capitals if the document expects
 * no pensions. Only those with at least two ages, as there is nothing to compare otherwise.
 */
export function byAge(expected: Expected[]) {
  const of: "pension" | "capital" = expected.some(({ pension }) => pension !== null) ? "pension" : "capital";
  const amountOf = ({ pension, per, capital }: Expected) => {
    if (of === "capital") {
      return capital;
    }
    return pension !== null && per !== null ? perMonth(pension, per) : null;
  };
  const groups = Map.groupBy(inOrder(expected), ({ scenario, rate }) => `${scenario} ${rate ?? ""}`);
  const forecasts = [...groups].flatMap(([key, group]) => {
    const ages = group.flatMap((each) => {
      const amount = amountOf(each);
      return amount === null ? [] : [{ ...each, amount: toCents(amount) }];
    });
    const [first] = ages;
    if (!first || ages.length < 2) {
      return [];
    }
    const regular = ages.find(({ isRegularAge }) => isRegularAge);
    return [
      {
        key,
        scenario: first.scenario,
        rate: first.rate,
        ages: ages.map(({ ageMonths, isRegularAge, capital, amount }) => ({
          ageMonths,
          isRegularAge,
          capital,
          amount,
          /** To the ordinary age to retire. Null if the document names none. */
          difference: regular ? amount - regular.amount : null,
        })),
      },
    ];
  });
  return { of, forecasts };
}
