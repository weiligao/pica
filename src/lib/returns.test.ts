import { describe, expect, it } from "vitest";
import { toCents } from "./import/amounts";
import { securityReturns, wholeReturn, yearlyReturns, type Snapshot, type ValuedTrade } from "./returns";

const held = (day: string, ...positions: [name: string, units: string | null, value: string][]): Snapshot => ({
  day,
  positions: positions.map(([name, units, value]) => ({
    ...{ name, isin: null, class: name === "Cash" ? "cash" : "shares", units, value },
  })),
});
const trade = (
  kind: ValuedTrade["kind"],
  day: string,
  name: string,
  units: string | null,
  amount: string | null,
  { fees = "0.00", taxes = "0.00", hasRate = true } = {},
): ValuedTrade => ({
  ...{ kind, day, name, units, isin: null, hasRate },
  ...{ amount: amount === null ? null : toCents(amount), fees: toCents(fees), taxes: toCents(taxes) },
});
const START = held("2025-12-31", ["A", "100", "10000.00"]);

describe("the return of a year", () => {
  it("is the change in value and the income before taxes, of the money invested", () => {
    const income = trade("income", "2026-12-31", "A", "100", "130.00", { taxes: "70.00" });
    const [year] = yearlyReturns([START, held("2026-12-31", ["A", "100", "10500.00"])], [income]);
    expect(year).toMatchObject({ year: "2026", from: "2025-12-31", to: "2026-12-31", missing: [] });
    expect(year?.result).toMatchObject({ gain: "700.00", percent: "7.00", income: "200.00" });
  });

  it("counts new money only for the days it was invested, and isn't a gain", () => {
    // 10000 for 365 days and 10000 for 73 are 12000 on average.
    const buy = trade("buy", "2026-10-19", "A", "100", "10000.00", { fees: "60.00" });
    const [year] = yearlyReturns([START, held("2026-12-31", ["A", "200", "20600.00"])], [buy]);
    expect(year?.result).toMatchObject({ gain: "600.00", percent: "5.00", bought: "10000.00" });
    expect(year).toMatchObject({ fees: "60.00", feesPercent: "0.50" });
  });

  it("takes off what the depot itself cost", () => {
    const fee = trade("fee", "2026-12-31", "Custody", null, "50.00", { fees: "50.00" });
    const [year] = yearlyReturns([START, held("2026-12-31", ["A", "100", "10000.00"])], [fee]);
    expect(year?.result).toMatchObject({ gain: "-50.00", percent: "-0.50", custody: "50.00" });
    expect(year).toMatchObject({ fees: "50.00", feesPercent: "0.50" });
  });

  it("starts with the first purchase if there was nothing before, and ends with the last sale", () => {
    const trades = [
      trade("buy", "2026-11-01", "A", "10", "1000.00"),
      trade("sell", "2026-12-01", "A", "10", "1100.00"),
    ];
    const [year] = yearlyReturns([held("2025-12-31"), held("2026-12-31")], trades);
    expect(year?.result).toMatchObject({ gain: "100.00", percent: "10.00", before: "0.00", after: "0.00" });
  });

  it("leaves out cash", () => {
    const [year] = yearlyReturns(
      [START, held("2026-12-31", ["A", "100", "11000.00"], ["Cash", "5000", "5000.00"])],
      [],
    );
    expect(year?.result).toMatchObject({ gain: "1000.00", after: "11000.00" });
  });

  it("has each security's own, the largest gain first", () => {
    const [year] = yearlyReturns(
      [
        held("2025-12-31", ["A", "1", "100.00"], ["B", "1", "100.00"]),
        held("2026-12-31", ["A", "1", "90.00"], ["B", "1", "120.00"]),
      ],
      [],
    );
    expect(year?.positions.map(({ name, result }) => [name, result?.percent])).toEqual([
      ["B", "20.00"],
      ["A", "-10.00"],
    ]);
  });
});

describe("a year with something missing", () => {
  const after = held("2026-12-31", ["A", "120.5", "12050.00"]);

  it.each([
    ["a purchase", [trade("buy", "2026-05-01", "A", "20", "2000.00", { fees: "5.00" })], { kind: "units" }],
    ["what a transfer was worth", [trade("transfer_in", "2026-05-01", "A", "20.5", null)], { kind: "transfer" }],
    ["a rate", [trade("buy", "2026-05-01", "A", "20.5", null, { hasRate: false })], { kind: "rate" }],
  ])("has no return without %s", (_what, trades, missing) => {
    const [year] = yearlyReturns([START, after], trades);
    expect(year).toMatchObject({ result: null, feesPercent: null, positions: [], missing: [missing] });
  });

  it("says how many units there should be, and which costs are known", () => {
    const [year] = yearlyReturns([START, after], [trade("buy", "2026-05-01", "A", "20", "2000.00", { fees: "5.00" })]);
    expect(year?.missing).toEqual([{ kind: "units", name: "A", before: "100", after: "120.5", expected: "120" }]);
    expect(year?.fees).toBe("5.00");
  });

  it("has no return if a statement doesn't print the units", () => {
    const [year] = yearlyReturns([START, held("2026-12-31", ["A", null, "10000.00"])], []);
    expect(year?.missing).toEqual([{ kind: "not_printed", name: "A" }]);
  });
});

it("takes a split as the same security, and leaves out one that took another's place", () => {
  const [split] = yearlyReturns(
    [START, held("2026-12-31", ["A", "200", "11000.00"])],
    [trade("exchange_in", "2026-05-01", "A", "100", null)],
  );
  expect(split?.positions[0]?.result).toMatchObject({ gain: "1000.00", percent: "10.00" });
  const [merger] = yearlyReturns(
    [START, held("2026-12-31", ["B", "50", "11000.00"])],
    [trade("exchange_out", "2026-05-01", "A", "100", null), trade("exchange_in", "2026-05-01", "B", "50", null)],
  );
  expect(merger?.result).toMatchObject({ gain: "1000.00", percent: "10.00" });
  expect(merger?.positions.map(({ result }) => result)).toEqual([null, null]);
});

it("goes from year to year without a gap, the newest first", () => {
  const days = ["2025-03-31", "2025-06-30", "2025-11-30", "2026-06-30", "2027-01-31"];
  const years = yearlyReturns(
    days.map((day) => held(day, ["A", "1", "1.00"])),
    [],
  );
  expect(years.map(({ year, from, to }) => [year, from, to])).toEqual([
    ["2027", "2026-06-30", "2027-01-31"],
    ["2026", "2025-11-30", "2026-06-30"],
    ["2025", "2025-03-31", "2025-11-30"],
  ]);
  expect(yearlyReturns([START], [])).toEqual([]);
});

describe("the whole time", () => {
  const days = ["2023-12-31", "2024-12-31", "2025-12-31"];
  const values = ["10000.00", "11000.00", "12100.00"];
  const grown = days.map((day, i) => held(day, ["A", "100", values[i] ?? ""]));

  it("has a return per year too if it is longer, with interest on interest", () => {
    const whole = wholeReturn(grown, []);
    expect(whole?.result).toMatchObject({ gain: "2100.00", percent: "21.00", perYear: "9.99" });
    expect(yearlyReturns(grown, []).map(({ result }) => [result?.percent, result?.perYear])).toEqual([
      ["10.00", null],
      ["10.00", null],
    ]);
  });

  it("counts later money from its day on, and costs per year", () => {
    const buy = trade("buy", "2024-12-31", "A", "100", "11000.00", { fees: "300.00" });
    const after = held("2025-12-31", ["A", "200", "24200.00"]);
    const whole = wholeReturn([...grown.slice(0, 2), after], [buy]);
    // Both grew by 10% a year; 300 of 15500 invested on average, over two years.
    expect(whole).toMatchObject({ result: { gain: "3200.00", perYear: "9.99" }, feesPerYear: "0.97" });
  });

  it("is a loss per year too, also if all is lost", () => {
    const halved = [grown[0], held("2025-12-31", ["A", "100", "5000.00"])].flatMap((each) => each ?? []);
    expect(wholeReturn(halved, [])?.result?.perYear).toBe("-29.26");
  });

  it("needs two statements", () => {
    expect(wholeReturn(grown.slice(0, 1), [])).toBeNull();
  });
});

it("gives a security its return although another one has something missing", () => {
  const before = held("2025-12-31", ["A", "1", "100.00"], ["B", "1", "100.00"], ["Cash", "5", "5.00"]);
  const after = held("2026-12-31", ["A", "1", "110.00"], ["B", "2", "200.00"]);
  expect(securityReturns([before, after], []).map(({ span, name, result }) => [span, name, result?.percent])).toEqual([
    ["", "B", undefined],
    ["", "A", "10.00"],
    ["2026", "B", undefined],
    ["2026", "A", "10.00"],
  ]);
});
