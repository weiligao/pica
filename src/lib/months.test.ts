import { describe, expect, it } from "vitest";
import type { Absence } from "./import/missing";
import { columnOf, linesOf, monthlySums, monthsOf, partsOf, shareOf, type MonthlySum } from "./months";

describe("monthsOf", () => {
  const account = (id: string, statements: [string, string][], absences: Absence[] = [], isMarked = true) => ({
    id,
    statements: statements.map(([firstDay, lastDay]) => ({ firstDay, lastDay })),
    absences,
    isMarked,
  });
  const marked = (...args: Parameters<typeof monthsOf>) =>
    monthsOf(...args).map(({ month, missing }) => [month, ...missing].join(" "));
  const all: [string, string][] = [["2026-09-01", "2026-11-30"]];

  it("marks where an account has no statement for some days, from its first one on", () => {
    const other = account("b", [
      ["2026-10-01", "2026-10-15"],
      ["2026-11-01", "2026-11-30"],
    ]);
    expect(marked([account("a", all), other])).toEqual(["2026-09", "2026-10 b", "2026-11"]);
    expect(marked([account("a", all), { ...other, isMarked: false }])).toEqual(["2026-09", "2026-10", "2026-11"]);
  });

  it("expects none on a weekend, nor where somebody said that there is none", () => {
    // January 31, 2026 is a Saturday.
    expect(marked([account("a", [["2026-01-01", "2026-01-30"]])])).toEqual(["2026-01"]);
    const ended = { firstDay: "2026-10-01", lastDay: null };
    const first: [string, string] = ["2026-09-01", "2026-09-30"];
    expect(marked([account("a", all), account("b", [first], [ended])])).toEqual(["2026-09", "2026-10", "2026-11"]);
    // One came after all.
    const again = account("b", [first, ["2026-11-01", "2026-11-30"]], [ended]);
    expect(marked([account("a", all), again])).toEqual(["2026-09", "2026-10 b", "2026-11"]);
  });

  it("says where somebody noted that there is no statement", () => {
    const noted = { firstDay: "2026-10-01", lastDay: "2026-10-31" };
    const other = account(
      "b",
      [
        ["2026-09-01", "2026-09-30"],
        ["2026-11-01", "2026-11-30"],
      ],
      [noted, { firstDay: "2026-12-01", lastDay: null }],
    );
    const months = monthsOf([account("a", [["2026-09-01", "2026-12-31"]]), other]);
    expect(months.map(({ missing, noted: all }) => [missing, all])).toEqual([
      [[], []],
      [[], ["b"]],
      [[], []],
      [[], []],
    ]);
  });

  it("keeps to the days looked at", () => {
    const some = account("a", [
      ["2026-09-01", "2026-09-30"],
      ["2026-11-01", "2026-11-30"],
    ]);
    expect(marked([some], { firstDay: "2026-10-10", lastDay: "2026-11-05" })).toEqual(["2026-10 a", "2026-11"]);
    expect(marked([])).toEqual([]);
  });
});

const sumOf = (category: MonthlySum["category"], amount: string, month = "2026-11"): MonthlySum => ({
  month,
  category,
  holder: "anna",
  accountId: "a",
  amount,
});

it("adds up each month's payments by category and account, in and out apart", () => {
  const paid = (category: MonthlySum["category"], cents: number | null) => ({
    month: "2026-11",
    category,
    holder: "anna",
    accountId: "a",
    cents: cents === null ? null : BigInt(cents),
  });
  expect(monthlySums([paid("shopping", -500), paid("shopping", -250), paid("shopping", 100), paid(null, -1)])).toEqual([
    sumOf("shopping", "-7.50"),
    sumOf("shopping", "1.00"),
    sumOf(null, "-0.01"),
  ]);
  expect(monthlySums([paid("shopping", -500), paid(null, null)])).toBeNull();
});

describe("partsOf", () => {
  const nine = (
    [
      "income",
      "groceries",
      "restaurants",
      "transport",
      "shopping",
      "leisure",
      "travel",
      "utilities",
      "medical",
    ] as const
  ).map((category, i) => sumOf(category, `-${90 - i}.00`));

  it("keeps a part's color, whatever is filtered", () => {
    const all = partsOf(nine.slice(0, 3), nine.slice(0, 3), "category");
    expect(all.map(({ id, color }) => `${id} ${color}`)).toEqual(["income 0", "groceries 1", "restaurants 2"]);
    expect(partsOf(nine.slice(2, 3), nine, "category")).toEqual([{ id: "restaurants", color: 2 }]);
    // One without a color of its own gets a free one.
    expect(partsOf([...nine.slice(0, 1), ...nine.slice(8)], nine, "category")).toEqual([
      { id: "income", color: 0 },
      { id: "medical", color: 1 },
    ]);
    expect(partsOf([sumOf(null, "-1.00")], [], null)).toEqual([{ id: "out", color: 1 }]);
  });

  it("puts the smallest together if there are more than colors, and loses nothing", () => {
    const parts = partsOf(nine, nine, "category");
    expect(parts).toHaveLength(8);
    expect(parts.at(-1)).toEqual({ id: "others", color: null });
    const column = columnOf(nine, "2026-11", parts, "category");
    expect(column.parts.at(-1)?.out).toBe(BigInt(-(83 + 82) * 100));
    expect(column.parts.reduce((total, { out }) => total + out, BigInt(0))).toBe(column.out);
  });
});

it("splits a month by what is asked for", () => {
  const sums = [sumOf("income", "10.00"), sumOf(null, "-4.00"), { ...sumOf(null, "-1.00"), holder: "beat" }];
  const of = (split: Parameters<typeof partsOf>[2]) => {
    const parts = partsOf(sums, sums, split);
    return parts.map(({ id }, i) => [id, ...Object.values(columnOf(sums, "2026-11", parts, split).parts[i] ?? {})]);
  };
  expect(of(null)).toEqual([
    ["in", BigInt(1000), BigInt(0)],
    ["out", BigInt(0), BigInt(-500)],
  ]);
  expect(of("category")).toEqual([
    ["income", BigInt(1000), BigInt(0)],
    ["open", BigInt(0), BigInt(-500)],
  ]);
  expect(of("holder")).toEqual([
    ["anna", BigInt(1000), BigInt(-400)],
    ["beat", BigInt(0), BigInt(-100)],
  ]);
  expect(columnOf(sums, "2026-10", [], null)).toEqual({ in: BigInt(0), out: BigInt(0), parts: [] });
});

it("draws lines at round amounts that hold every column", () => {
  const lines = (...columns: [number, number][]) =>
    linesOf(columns.map(([moneyIn, out]) => ({ in: BigInt(moneyIn * 100), out: BigInt(out * 100) }))).map(
      (line) => Number(line) / 100,
    );
  expect(lines([5260, -1909], [9800, -100])).toEqual([10000, 8000, 6000, 4000, 2000, 0, -2000]);
  expect(lines([0, -45])).toEqual([0, -10, -20, -30, -40, -50]);
  expect(lines([0, 0])).toEqual([0]);
  expect(shareOf(BigInt(-25), BigInt(100))).toBe(25);
  expect(shareOf(BigInt(0), BigInt(0))).toBe(0);
});
