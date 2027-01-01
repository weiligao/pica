import { describe, expect, it } from "vitest";
import { limitsWith, suspicious, type Limits, type Suspicion } from "./suspicious";

type Row = [
  day: string,
  amount: string,
  payee?: string | null,
  more?: { accountId?: string; category?: "cash"; text?: string },
];
const ALL_DAYS = [{ accountId: "a", firstDay: "2020-01-01", lastDay: "2030-12-31" }];
/** From long ago, so that the account isn't new. */
const OLD: Row = ["2024-01-02", "-1.00", "Kiosk"];

const find = (
  rows: Row[],
  statements = ALL_DAYS,
  answered: [string, Suspicion][] = [],
  changed: Partial<Limits> = {},
) =>
  suspicious(
    rows.map(([day, amount, payee = "Muster", more]) => ({
      ...{ id: `${day} ${amount}`, accountId: "a", currency: "CHF", text: "Text", category: null },
      ...{ day, amount, payee, ...more },
    })),
    statements,
    (id, kind) => answered.some(([paymentId, of]) => paymentId === id && of === kind),
    limitsWith(changed),
  ).map(({ payment, reasons }) => [payment.day, ...reasons.map(({ kind }) => kind)]);

describe("paid twice", () => {
  it("is the same amount to the same payee within two weeks, also from another account", () => {
    expect(
      find([
        ["2026-11-01", "-80.00"],
        ["2026-11-15", "-80.00", "MUSTER", { accountId: "b" }],
      ]),
    ).toEqual([["2026-11-15", "twice"]]);
    for (const other of [
      ["2026-11-16", "-80.00"],
      ["2026-11-02", "-80.05"],
      ["2026-11-02", "80.00"],
      ["2026-11-02", "-80.00", "Beispiel"],
      ["2026-11-02", "-80.00", "Muster", { category: "cash" }],
    ] satisfies Row[]) {
      expect(find([["2026-11-01", "-80.00"], other])).toEqual([]);
    }
    expect(
      find([
        ["2026-11-01", "-49.95"],
        ["2026-11-02", "-49.95"],
      ]),
    ).toEqual([]);
  });

  it("goes by the bank's text if the payee is unknown", () => {
    expect(
      find([
        ["2026-11-01", "-80.00", null],
        ["2026-11-02", "-80.00", null],
      ]),
    ).toEqual([["2026-11-02", "twice"]]);
    expect(
      find([
        ["2026-11-01", "-80.00", null],
        ["2026-11-02", "-80.00", null, { text: "Anders" }],
      ]),
    ).toEqual([]);
  });

  it("is no habit, and is pointed out for a year", () => {
    const weekly: Row[] = [1, 8, 15, 22, 29].map((day) => [`2026-10-${String(day).padStart(2, "0")}`, "-60.00"]);
    expect(find(weekly)).toEqual([
      ["2026-10-15", "twice"],
      ["2026-10-08", "twice"],
    ]);
    const pair: Row[] = [
      ["2025-11-01", "-80.00"],
      ["2025-11-02", "-80.00"],
    ];
    expect(find([...pair, ["2026-11-02", "-1.00", "Kiosk"]])).toEqual([["2025-11-02", "twice"]]);
    expect(find([...pair, ["2026-11-03", "-1.00", "Kiosk"]])).toEqual([]);
  });
});

describe("unusually high", () => {
  const before: Row[] = [
    ["2026-01-05", "-90.00"],
    ["2026-03-07", "-120.00"],
    ["2026-08-01", "-70.00"],
  ];
  it("is more than twice what the payee got at most in a year", () => {
    expect(find([...before, ["2026-11-02", "-240.05"]])).toEqual([["2026-11-02", "high"]]);
    expect(find([...before, ["2026-11-02", "-240.00"]])).toEqual([]);
    expect(find([...before.slice(1), ["2026-11-02", "-240.05"]])).toEqual([]);
    // The first is too long ago.
    expect(find([...before, ["2027-01-06", "-240.05"]])).toEqual([]);
  });

  it("is also at least 100 more", () => {
    const small: Row[] = before.map(([day]) => [day, "-10.00"]);
    expect(find([...small, ["2026-11-02", "-109.95"]])).toEqual([]);
    expect(find([...small, ["2026-11-02", "-110.00"]])).toEqual([["2026-11-02", "high"]]);
  });
});

describe("to somebody unknown", () => {
  it("is a large payment to a payee that never was there before", () => {
    expect(find([OLD, ["2026-11-02", "-500.00"]])).toEqual([["2026-11-02", "unknown"]]);
    expect(find([OLD, ["2026-11-02", "-499.95"]])).toEqual([]);
    expect(find([OLD, ["2026-11-02", "-500.00", null]])).toEqual([]);
    expect(find([OLD, ["2025-05-02", "20.00", "muster"], ["2026-11-02", "-500.00"]])).toEqual([]);
  });

  it("isn't pointed out while the account is new to Pica", () => {
    expect(
      find([
        ["2026-05-07", "-1.00", "Kiosk"],
        ["2026-11-02", "-500.00"],
      ]),
    ).toEqual([]);
    expect(find([OLD, ["2026-11-02", "-500.00", "Muster", { accountId: "b" }]])).toEqual([]);
  });

  it("is only pointed out for three months", () => {
    expect(find([OLD, ["2026-08-02", "-500.00"], ["2026-11-01", "-1.00", "Kiosk"]])).toEqual([]);
    expect(find([OLD, ["2026-08-03", "-500.00"], ["2026-11-01", "-1.00", "Kiosk"]])).toEqual([
      ["2026-08-03", "unknown"],
    ]);
  });
});

describe("a regular payment that didn't come", () => {
  const monthly: Row[] = [
    ["2026-06-25", "5000.00"],
    ["2026-07-24", "5000.00"],
    ["2026-08-25", "5100.00"],
    ["2026-09-25", "5000.00"],
  ];
  const until = (lastDay: string, accountId = "a") => [{ accountId, firstDay: "2026-01-01", lastDay }];
  it("is known once the account's statements go on for long enough", () => {
    expect(find(monthly, until("2026-11-05"))).toEqual([["2026-09-25", "overdue"]]);
    expect(find(monthly, until("2026-11-04"))).toEqual([]);
    expect(find(monthly, until("2026-11-30", "b"))).toEqual([]);
    expect(find([...monthly, ["2026-10-26", "5000.00"]], until("2026-11-05"))).toEqual([]);
  });

  it("needs a rhythm", () => {
    expect(find(monthly.slice(1), until("2026-12-31"))).toEqual([]);
    expect(find([...monthly.slice(0, 3), ["2026-09-10", "5000.00"]], until("2026-12-31"))).toEqual([]);
  });

  it("can also come every quarter, half year or year", () => {
    for (const days of [
      ["2026-01-05", "2026-04-07", "2026-07-06"],
      ["2025-01-31", "2025-07-31", "2026-01-30"],
      ["2023-09-01", "2024-09-02", "2025-09-01"],
    ]) {
      expect(find(days.map((day) => [day, "-80.00"]))).toEqual([[days[2], "overdue"]]);
    }
  });

  it("is forgotten after three months", () => {
    expect(find([...monthly, ["2027-02-03", "-1.00", "Kiosk"]])).toEqual([["2026-09-25", "overdue"]]);
    expect(find([...monthly, ["2027-02-04", "-1.00", "Kiosk"]])).toEqual([]);
  });
});

it("leaves out what somebody already looked at, but not for another reason", () => {
  const rows: Row[] = [OLD, ["2026-11-01", "-800.00"], ["2026-11-02", "-800.00"]];
  expect(find(rows)).toEqual([
    ["2026-11-02", "twice"],
    ["2026-11-01", "unknown"],
  ]);
  expect(find(rows, ALL_DAYS, [["2026-11-02 -800.00", "twice"]])).toEqual([["2026-11-01", "unknown"]]);
  expect(find(rows, ALL_DAYS, [["2026-11-02 -800.00", "high"]])).toHaveLength(2);
});

it("follows the limits somebody changed", () => {
  const found = (rows: Row[], changed: Partial<Limits>) => find(rows, ALL_DAYS, [], changed);
  const pair: Row[] = [
    ["2026-11-01", "-20.00"],
    ["2026-11-21", "-20.00"],
  ];
  expect(found(pair, { twice_from: 20, twice_within: 20 })).toEqual([["2026-11-21", "twice"]]);
  expect(found(pair, { twice_from: 21, twice_within: 20 })).toEqual([]);
  expect(found(pair, { twice_from: 20, twice_within: 19 })).toEqual([]);
  const usual: Row[] = [
    ["2026-01-05", "-100.00"],
    ["2026-03-07", "-100.00"],
    ["2026-08-01", "-100.00"],
  ];
  expect(found([...usual, ["2026-11-02", "-130.00"]], { high_times: 1, high_by: 30 })).toEqual([
    ["2026-11-02", "high"],
  ]);
  expect(found([...usual, ["2026-11-02", "-130.00"]], { high_times: 1, high_by: 31 })).toEqual([]);
  expect(found([...usual, ["2026-11-02", "-300.00"]], { high_times: 3 })).toEqual([]);
  expect(found([OLD, ["2026-11-02", "-60.00"]], { unknown_from: 60 })).toEqual([["2026-11-02", "unknown"]]);
  const quarterly: Row[] = [
    ["2026-01-05", "-8.00"],
    ["2026-04-07", "-8.00"],
    ["2026-07-06", "-8.00"],
  ];
  // 101 days after July 6, and the grace.
  const until = [{ accountId: "a", firstDay: "2026-01-01", lastDay: "2026-10-15" }];
  expect(find(quarterly, until, [], { overdue_after: 0 })).toEqual([["2026-07-06", "overdue"]]);
  expect(find(quarterly, until)).toEqual([]);
});
