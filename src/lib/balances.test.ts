import { expect, it } from "vitest";
import { balancesOf, linked } from "./balances";

const statement = (lastDay: string, closing = "1.00") => ({ id: lastDay, lastDay, closing });

it("puts each balance where its day is, oldest first, and says where a year starts", () => {
  const { points, years } = balancesOf(
    [statement("2026-12-31", "-5.50"), statement("2024-12-31", "10.00"), statement("2025-12-31")],
    [],
  );
  expect(points.map(({ balance, place }) => [Number(balance), place])).toEqual([
    [1000, 0],
    [100, 50],
    [-550, 100],
  ]);
  expect(years.map(({ year }) => year)).toEqual(["2025", "2026"]);
  expect(years[1]?.place).toBeCloseTo(50.1, 1);
  expect(balancesOf([statement("2026-12-31")], []).points[0]?.place).toBe(0);
});

it("joins no balances with days in between that have no statement", () => {
  const all = ["2026-09-30", "2026-10-31", "2026-12-31"].map((day) => statement(day));
  const runs = (...gaps: string[]) =>
    linked(
      balancesOf(
        all,
        gaps.map((firstDay) => ({ firstDay })),
      ).points,
    ).map((run) => run.map(({ day }) => day.slice(5, 7)).join());
  expect(runs()).toEqual(["09,10,12"]);
  expect(runs("2026-11-01")).toEqual(["09,10", "12"]);
  // Not due yet, or before the first.
  expect(runs("2027-01-01", "2026-08-01")).toEqual(["09,10,12"]);
  expect(linked([])).toEqual([]);
});
