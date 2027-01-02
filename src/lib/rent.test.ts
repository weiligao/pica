import { describe, expect, it } from "vitest";
import { canBeCompanyExpense } from "./company-expenses";
import { canBeOfProperty, daysNoted, daysWithout, interestIn, rentPartOf, yearUpTo } from "./rent";

const YEAR = { firstDay: "2025-12-01", lastDay: "2026-11-30" };

it.each([
  ["rental_income", "2000.00", "rent"],
  ["rental_income", "-50.00", "rent"],
  ["property_upkeep", "-300.00", "cost"],
  ["insurance", "40.00", "cost"],
  [null, "-10.00", "cost"],
  [null, "2000.00", "unclear"],
  ["income", "2000.00", "unclear"],
  ["pension_income", "2000.00", "unclear"],
  ["rent_deposit", "4000.00", null],
  ["rent_deposit", "-4000.00", null],
  ["loan_payment", "-4000.00", null],
  ["loan_interest", "-1500.00", null],
  ["property_purchase", "-900000.00", null],
  ["own_transfer", "-100.00", null],
] as const)("counts %s of %s as %s", (category, amount, part) => {
  expect(rentPartOf({ category, amount })).toBe(part);
});

it.each([
  ["2026-11-30", YEAR],
  ["2026-12-15", YEAR],
  ["2026-12-31", { firstDay: "2026-01-01", lastDay: "2026-12-31" }],
  ["2028-02-29", { firstDay: "2027-03-01", lastDay: "2028-02-29" }],
  ["2026-01-05", { firstDay: "2025-01-01", lastDay: "2025-12-31" }],
])("looks at the twelve full months up to %s", (day, year) => {
  expect(yearUpTo(day)).toEqual(year);
});

it("offers only what makes sense for a category", () => {
  expect([null, "rental_income", "property_upkeep", "groceries"].map((c) => canBeOfProperty(c as null))).toEqual([
    ...[true, true, true, false],
  ]);
  expect([null, "travel", "income", "rental_income"].map((c) => canBeCompanyExpense(c as null))).toEqual([
    ...[true, true, true, false],
  ]);
});

describe("days without a statement", () => {
  it("are those nobody explained, before the first statement too", () => {
    expect(
      daysWithout(
        [
          { firstDay: "2026-03-01", lastDay: "2026-05-31" },
          { firstDay: "2026-08-01", lastDay: "2026-11-30" },
        ],
        [{ firstDay: "2026-06-01", lastDay: "2026-06-30" }],
        YEAR,
      ),
    ).toEqual([
      { firstDay: "2025-12-01", lastDay: "2026-02-28" },
      { firstDay: "2026-07-01", lastDay: "2026-07-31" },
    ]);
  });
  it("leave out weekends, and a closed account until another statement comes", () => {
    const statements = [{ firstDay: "2025-12-01", lastDay: "2026-10-30" }];
    const closed = { firstDay: "2026-11-01", lastDay: null };
    expect(daysWithout(statements, [closed], YEAR)).toEqual([]);
    const later = { firstDay: "2026-11-15", lastDay: "2026-11-30" };
    expect(daysWithout([...statements, later], [closed], YEAR)).toEqual([
      { firstDay: "2026-10-31", lastDay: "2026-11-14" },
    ]);
  });
});

it("knows the days of which somebody said that there is no statement, unless there is one or no more will come", () => {
  const statements = [{ firstDay: "2026-03-01", lastDay: "2026-10-31" }];
  const absences = [
    { firstDay: "2025-06-01", lastDay: "2026-03-31" },
    { firstDay: "2026-11-01", lastDay: null },
  ];
  expect(daysNoted(statements, absences, YEAR)).toEqual([{ firstDay: "2025-12-01", lastDay: "2026-02-28" }]);
});

describe("a loan's interest", () => {
  const quarter = { firstDay: "2026-10-01", lastDay: "2026-12-31", amount: "920.00" };
  it("is taken by days, and the rest is missing", () => {
    expect(interestIn([quarter], YEAR)).toEqual({
      parts: [{ day: "2026-11-30", amount: "610.00" }],
      without: [{ firstDay: "2025-12-01", lastDay: "2026-09-30" }],
    });
  });
  it("counts once if a notice and a yearly statement cover the same days", () => {
    const whole = { firstDay: "2025-12-01", lastDay: "2026-11-30", amount: "3650.00" };
    const november = { firstDay: "2026-11-01", lastDay: "2026-11-30", amount: "250.00" };
    expect(interestIn([whole, november], YEAR)).toEqual({
      parts: [
        { day: "2026-10-31", amount: "3350.00" },
        { day: "2026-11-30", amount: "250.00" },
      ],
      without: [],
    });
  });
});
