import { describe, expect, it } from "vitest";
import type { Category } from "./categories";
import type { Absence } from "./import/missing";
import { regularPayments } from "./regular";

type Row = [
  day: string,
  amount: string,
  more?: { payee?: string | null; category?: Category; accountId?: string; holderId?: string | null },
];
const UP_TO_2026 = [{ accountId: "a", firstDay: "2025-01-01", lastDay: "2026-12-31" }];

const find = (
  rows: Row[],
  statements = UP_TO_2026,
  absences: (Absence & { accountId: string })[] = [],
  category: Category | null = null,
) =>
  regularPayments(
    rows.map(([day, amount, more], i) => ({
      ...{ id: String(i), accountId: "a", holderId: "anna", currency: "CHF", payee: "Muster" },
      ...{ category, day, amount, ...more },
    })),
    { statements, absences },
  ).map(({ payment, every, amount, perMonth, since, isMaybeOlder }) => ({
    ...{ latest: payment.day, every, amount, perMonth, since, isMaybeOlder },
  }));

/** One on this day of each month of 2026. */
const monthly = (months: number[], amount: string, day = "25", more?: Row[2]): Row[] =>
  months.map((month) => [`2026-${String(month).padStart(2, "0")}-${day}`, amount, more]);
const LAST_MONTHS = [9, 10, 11, 12];

describe("the rhythm", () => {
  it("is found for money in and out, with the amount per month", () => {
    expect(find(monthly(LAST_MONTHS, "5000.00"))).toEqual([
      {
        ...{ latest: "2026-12-25", every: "month", amount: "5000.00", perMonth: "5000.00" },
        ...{ since: "2026-09-25", isMaybeOlder: false },
      },
    ]);
    expect(find(monthly([6, 9, 12], "-100.00"))).toMatchObject([
      { every: "quarter", amount: "-100.00", perMonth: "-33.33" },
    ]);
    expect(
      find([
        ["2025-12-20", "-200.00"],
        ["2026-06-19", "-200.00"],
        ["2026-12-18", "-200.00"],
      ]),
    ).toMatchObject([{ every: "half_year", perMonth: "-33.33" }]);
  });

  it("needs three times, or two for a yearly bill", () => {
    expect(find(monthly([11, 12], "-20.00"))).toEqual([]);
    const yearly: Row[] = [
      ["2025-12-10", "-580.00"],
      ["2026-12-09", "-600.00"],
    ];
    expect(find(yearly)).toEqual([]);
    expect(find(yearly, UP_TO_2026, [], "insurance")).toMatchObject([
      { every: "year", amount: "-600.00", perMonth: "-50.00", since: "2025-12-10" },
    ]);
    expect(find(yearly, UP_TO_2026, [], "subscriptions")).toHaveLength(1);
    expect(find([...yearly, ["2026-12-20", "-90.00"]], UP_TO_2026, [], "insurance")).toMatchObject([{ every: "year" }]);
  });

  it("isn't seen in payments every week, without a pattern, or without a payee", () => {
    const weekly = Array.from({ length: 20 }, (_, i): Row => {
      const day = new Date(Date.UTC(2026, 7, 3 + i * 7)).toISOString().slice(0, 10);
      return [day, "-30.00"];
    });
    expect(find(weekly)).toEqual([]);
    expect(
      find([
        ["2026-09-01", "-30.00"],
        ["2026-09-28", "-30.00"],
        ["2026-12-20", "-30.00"],
      ]),
    ).toEqual([]);
    expect(find(monthly(LAST_MONTHS, "-30.00", "25", { payee: null }))).toEqual([]);
  });

  it("is kept apart by person, currency and direction, and follows a person to another account", () => {
    const other = { accountId: "b" };
    const statements = [...UP_TO_2026, { ...UP_TO_2026[0], ...other, firstDay: "2025-01-01", lastDay: "2026-12-31" }];
    const moved = [...monthly([9, 10], "5000.00"), ...monthly([11, 12], "5000.00", "25", other)];
    expect(find(moved, statements)).toMatchObject([{ since: "2026-09-25" }]);
    const ofTwo = [
      ...monthly(LAST_MONTHS, "5000.00"),
      ...monthly(LAST_MONTHS, "4000.00", "25", { ...other, holderId: "beat" }),
    ];
    expect(find(ofTwo, statements)).toHaveLength(2);
  });
});

describe("amounts", () => {
  it("may differ for a salary or a bill, but not for anything else", () => {
    const rows: Row[] = [
      ["2026-09-10", "-30.00"],
      ["2026-10-10", "-85.00"],
      ["2026-11-10", "-42.00"],
      ["2026-12-10", "-120.00"],
    ];
    expect(find(rows, UP_TO_2026, [], "leisure")).toEqual([]);
    expect(find(rows, UP_TO_2026, [], "utilities")).toMatchObject([{ amount: "-85.00" }]);
    const income = rows.map(([day, amount]): Row => [day, amount.slice(1)]);
    expect(find(income, UP_TO_2026, [], "insurance")).toEqual([]);
    expect(find(income, UP_TO_2026, [], "income")).toHaveLength(1);
    expect(find(income, UP_TO_2026, [], "pension_income")).toHaveLength(1);
    expect(find(income, UP_TO_2026, [], "rent_deposit")).toEqual([]);
  });

  it("aren't raised by a 13th salary, on the same day or another", () => {
    const usual = { every: "month", amount: "5000.00", since: "2026-06-25" };
    const before = monthly([6, 7, 8, 9, 10, 11], "5000.00");
    for (const december of [
      [["2026-12-25", "10000.00"]],
      [
        ["2026-12-25", "5000.00"],
        ["2026-12-25", "5000.00"],
      ],
      [
        ["2026-12-18", "5000.00"],
        ["2026-12-25", "5000.00"],
      ],
      [
        ["2026-12-25", "5000.00"],
        ["2026-12-30", "4500.00"],
      ],
    ] satisfies Row[][]) {
      expect(find([...before, ...december], UP_TO_2026, [], "income")).toMatchObject([usual]);
    }
  });

  it("tell two contracts with one payee apart", () => {
    expect(
      find([...monthly(LAST_MONTHS, "-45.00", "03"), ...monthly([6, 9, 12], "-320.00", "15")].sort(byDay)),
    ).toMatchObject([
      { every: "quarter", amount: "-320.00" },
      { every: "month", amount: "-45.00" },
    ]);
  });

  it("of food, cash, savings and transfers never count", () => {
    for (const category of ["groceries", "cash", "pension_saving", "investments", "family_transfer"] as const) {
      expect(find(monthly(LAST_MONTHS, "-100.00"), UP_TO_2026, [], category)).toEqual([]);
    }
  });
});

describe("statements", () => {
  it("that go on without a payment show that it ended", () => {
    expect(find(monthly([8, 9, 10], "-20.00"))).toEqual([]);
    const upToNovember = [{ accountId: "a", firstDay: "2025-01-01", lastDay: "2026-11-15" }];
    expect(find(monthly([8, 9, 10], "-20.00"), upToNovember)).toHaveLength(1);
    const noMore = [{ accountId: "a", firstDay: "2026-11-16", lastDay: null }];
    expect(find(monthly([8, 9, 10], "-20.00"), upToNovember, noMore)).toEqual([]);
  });

  it("of an account that are too old say nothing about today", () => {
    const old = [{ accountId: "a", firstDay: "2026-01-01", lastDay: "2026-03-31" }];
    const rows = monthly([1, 2, 3], "-20.00");
    expect(find(rows, old)).toHaveLength(1);
    expect(find([...rows, ["2026-12-01", "-5.00", { payee: "Kiosk", accountId: "b" }]], old)).toEqual([]);
  });

  it("that are missing may hide a payment, but one that is there may not", () => {
    const rows = monthly([8, 9, 11, 12], "-20.00");
    expect(find(rows)).toEqual([]);
    const withoutOctober = [
      { accountId: "a", firstDay: "2026-08-01", lastDay: "2026-09-30" },
      { accountId: "a", firstDay: "2026-11-01", lastDay: "2026-12-31" },
    ];
    expect(find(rows, withoutOctober)).toMatchObject([{ since: "2026-08-25", isMaybeOlder: true }]);
  });

  it("without two payments in a row leave the rhythm open", () => {
    const some = [3, 6, 9].map((month) => ({
      accountId: "a",
      firstDay: `2026-0${month}-01`,
      lastDay: `2026-0${month}-28`,
    }));
    expect(find(monthly([3, 6, 9], "-20.00"), some)).toMatchObject([{ every: "quarter" }]);
  });
});

function byDay([a]: Row, [b]: Row) {
  return a.localeCompare(b);
}
