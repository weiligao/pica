import { describe, expect, it } from "vitest";
import {
  courseOfCertificate,
  courseOfDeposit,
  courseOfProperty,
  courseOfSavings,
  earnedIn,
  returnsByKind,
  valueOn,
  type AssetKind,
  type Course,
} from "./asset-returns";

const YEAR = "2026";
/** The return of one asset alone, as the page shows it. */
function shown(course: Course | "missing" | null, kind: AssetKind = "savings") {
  const asset = { kind, year: YEAR, name: "", holderId: null };
  return course === null || course === "missing"
    ? course
    : returnsByKind([{ ...asset, earned: earnedIn(course) }]).map(({ gain, invested, percent }) => [
        gain,
        invested,
        percent,
      ])[0];
}

describe("savings", () => {
  const interest = { day: "2026-12-31", amount: "100.00", category: "investment_income" as const };
  const year = { firstDay: "2026-01-01", lastDay: "2026-12-31", opening: "10000.00", closing: "10100.00" };

  it("earn their interest, less fees", () => {
    expect(shown(courseOfSavings([{ ...year, payments: [interest] }], [], YEAR))).toEqual([
      "100.00",
      "10000.00",
      "1.00",
    ]);
    const fee = { day: "2026-06-30", amount: "-20.00", category: "bank_fees" as const };
    expect(shown(courseOfSavings([{ ...year, closing: "10080.00", payments: [fee, interest] }], [], YEAR))).toEqual([
      "80.00",
      "10000.00",
      "0.80",
    ]);
  });

  it("count money paid in from its day on, and leave out other years", () => {
    const payments = [
      { day: "2025-12-31", amount: "-500.00", category: "investment_income" as const },
      { day: "2026-07-02", amount: "3650.00", category: "own_transfer" as const },
      interest,
    ];
    const statement = { ...year, firstDay: "2025-12-01", opening: "10500.00", closing: "13750.00", payments };
    // 183 of 365 days.
    expect(shown(courseOfSavings([statement], [], YEAR))).toEqual(["100.00", "11830.00", "0.85"]);
  });

  it("have no return if something is missing", () => {
    const half = { ...year, lastDay: "2026-06-30", closing: "10000.00", payments: [] };
    expect(courseOfSavings([half], [], YEAR)).toBe("missing");
    expect(shown(courseOfSavings([half], [{ firstDay: "2026-07-01", lastDay: null }], YEAR))?.[2]).toBe("0.00");
    expect(courseOfSavings([{ ...year, payments: [{ ...interest, category: "income" }] }], [], YEAR)).toBe("missing");
    expect(courseOfSavings([half], [], "2027")).toBeNull();
  });

  it("can be opened and closed within the year", () => {
    const short = { firstDay: "2026-03-01", lastDay: "2026-05-31", opening: "0.00", closing: "0.00" };
    const payments = [
      { day: "2026-03-01", amount: "1000.00", category: "own_transfer" as const },
      { day: "2026-05-31", amount: "5.00", category: "investment_income" as const },
      { day: "2026-05-31", amount: "-1005.00", category: "own_transfer" as const },
    ];
    expect(courseOfSavings([{ ...short, payments }], [], YEAR)).toMatchObject({
      firstDay: "2026-03-01",
      lastDay: "2026-05-31",
    });
    expect(shown(courseOfSavings([{ ...short, payments }], [], YEAR))?.[0]).toBe("5.00");
  });
});

it("gives a time deposit its interest for the days it ran", () => {
  const deposit = { day: "2025-07-01", balance: "10000.00", rate: "1.5", lastDay: "2026-07-02" };
  expect(shown(courseOfDeposit([deposit], YEAR), "time_deposit")).toEqual(["74.79", "10000.00", "0.75"]);
  const renewed = { day: "2026-07-02", balance: "10150.00", rate: "1", lastDay: "2027-07-02" };
  // Interest paid into it isn't counted twice.
  expect(shown(courseOfDeposit([deposit, renewed], YEAR), "time_deposit")).toEqual(["125.67", "10075.20", "1.25"]);
  expect(courseOfDeposit([{ ...deposit, rate: null }], YEAR)).toBe("missing");
  expect(courseOfDeposit([deposit], "2027")).toBeNull();
});

it("gives a pension fund the interest on its certificate", () => {
  const certificate = {
    day: "2026-12-31",
    closing: "106050.00",
    paidIn: "5000.00",
    allowances: null,
    interest: "1050.00",
  };
  expect(shown(courseOfCertificate([certificate], YEAR), "pension_fund")).toEqual(["1050.00", "102506.84", "1.02"]);
  // One of early January is about the year before.
  expect(courseOfCertificate([{ ...certificate, day: "2027-01-01" }], YEAR)).not.toBeNull();
  expect(courseOfCertificate([{ ...certificate, interest: null }], YEAR)).toBe("missing");
  expect(courseOfCertificate([certificate], "2025")).toBeNull();
});

it("spreads a property's change in value evenly", () => {
  const values = [
    { day: "2025-01-01", value: "500000.00" },
    { day: "2027-01-01", value: "510000.00" },
  ];
  expect(valueOn(values, "2026-01-01")).toBe(BigInt(505_000_00));
  expect(valueOn(values, "2024-12-31")).toBeNull();
  expect(valueOn(values, "2030-01-01")).toBe(BigInt(510_000_00));
  const course = courseOfProperty(values, YEAR);
  expect(course).toMatchObject({ firstDay: "2026-01-01", lastDay: "2026-12-31", before: BigInt(505_000_00) });
  expect(courseOfProperty(values, "2024")).toBeNull();
});

it("adds up all of a kind and puts the best first", () => {
  const days = { firstDay: "2026-01-01", lastDay: "2026-12-31" };
  const asset = (kind: AssetKind, gain: number, capital: number) => ({
    ...{ kind, year: YEAR, name: "", holderId: null },
    earned: { ...days, gain: BigInt(gain), capitalDays: BigInt(capital * 365) },
  });
  const unknown = { kind: "savings" as const, year: YEAR, name: "", holderId: null, earned: null };
  const found = returnsByKind([
    ...[asset("savings", 100, 10_000), asset("savings", 0, 10_000), asset("securities", -300, 10_000)],
    ...[asset("property", 400, 10_000), unknown, { ...unknown, kind: "pension" as const }],
  ]);
  expect(found.map(({ kind, gain, percent }) => [kind, gain, percent])).toEqual([
    ["property", "4.00", "4.00"],
    ["savings", "1.00", "0.50"],
    ["securities", "-3.00", "-3.00"],
  ]);
});
