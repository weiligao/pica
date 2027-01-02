import { describe, expect, it } from "vitest";
import {
  complete,
  amountsToFind,
  withoutTransfersOfParts,
  readingProblems as problemsOn,
  statementReading,
  type StatementReading,
} from "./statement";

const payment = { date: "2026-11-05", text: "Corner  Shop Zurich", payee: "corner shop", category: null };
const reading: StatementReading = {
  file: { id: "file:///drive/one", name: "a.pdf" },
  bank: "Musterbank",
  account_numbers: ["CH00 0000 0000 0000 0123 4"],
  account_last_digits: null,
  account_type: "everyday",
  currency: "CHF",
  holder_name: "Anna Muster",
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  opening_balance: "1000.00",
  total_before_rounding: null,
  closing_balance: "4404.90",
  payments: [
    { ...payment, amount: "5250.50" },
    { ...payment, amount: "-1800.00" },
    { ...payment, amount: "-45.60" },
  ],
};

const readingProblems = (read: StatementReading, today = "2026-12-05") => problemsOn(read, today);

describe("readingProblems", () => {
  it("accepts a statement that adds up", () => {
    expect(statementReading.safeParse(reading).success).toBe(true);
    expect(readingProblems(reading)).toEqual([]);
  });

  it.each(["CNY", "RMB"])("takes %s as CNY, the code exchange rates have", (currency) => {
    expect(statementReading.parse({ ...reading, currency }).currency).toBe("CNY");
  });

  it("accepts terms of a time deposit only for one", () => {
    const time_deposit = { rate: "1.25", last_day: "2027-05-31" };
    expect(readingProblems({ ...reading, time_deposit, account_type: "time_deposit" })).toEqual([]);
    expect(readingProblems({ ...reading, time_deposit })).toEqual(["Only a time deposit has the terms of one."]);
  });

  it("notices a difference of one cent", () => {
    expect(readingProblems({ ...reading, closing_balance: "4404.91" })).toEqual([
      "The opening balance and the payments don't add up to the closing balance.",
    ]);
  });

  describe("with a total rounded to 5 centimes", () => {
    const bill = (before: string, closing: string, values: Partial<StatementReading> = {}) =>
      readingProblems({
        ...reading,
        account_type: "card",
        opening_balance: "0.00",
        total_before_rounding: before,
        closing_balance: closing,
        payments: [{ ...payment, amount: before }],
        ...values,
      });
    const notRounded =
      "Give a total before rounding only for a card's bill in CHF whose closing balance is that total rounded to the nearest 5 centimes.";

    it.each([
      ["-123.47", "-123.45"],
      ["-123.43", "-123.45"],
      ["-123.48", "-123.50"],
      ["-0.02", "0.00"],
      ["12.01", "12.00"],
    ])("accepts %s as %s", (before, closing) => {
      expect(bill(before, closing)).toEqual([]);
    });

    it.each([
      ["-123.47", "-123.50"],
      ["-123.47", "-123.46"],
      ["-123.45", "-123.45"],
      ["-123.47", "123.45"],
    ])("refuses %s as %s", (before, closing) => {
      expect(bill(before, closing)).toEqual([notRounded]);
    });

    it("refuses it for other accounts and currencies, and if the payments don't give the exact total", () => {
      expect(bill("-123.47", "-123.45", { account_type: "everyday" })).toEqual([notRounded]);
      expect(bill("-123.47", "-123.45", { currency: "EUR" })).toEqual([notRounded]);
      expect(bill("-123.47", "-123.45", { payments: [{ ...payment, amount: "-123.46" }] })).toEqual([
        "The opening balance and the payments don't add up to the total before rounding.",
      ]);
    });
  });

  it("works out what isn't printed, without going outside the document", () => {
    const open = { ...reading, period_start: null, opening_balance: null, period_end: "2026-11-30" };
    const on = (date: string) => ({ ...payment, amount: "-5.00", date });
    const unprinted = { isStartPrinted: false, isOpeningPrinted: false };
    const withTwo = { ...open, closing_balance: "90.00", payments: [on("2026-11-11"), on("2026-11-10")] };
    expect(complete(withTwo)).toEqual({ ...unprinted, firstDay: "2026-11-01", opening: "100.00" });
    expect(complete({ ...withTwo, period_end: "2026-11-20" }).firstDay).toBe("2026-11-10");
    expect(complete({ ...withTwo, period_end: "2026-11-20", payments: [] })).toMatchObject({
      ...{ firstDay: "2026-11-20", opening: "90.00" },
    });
    expect(readingProblems(withTwo)).toEqual([]);
  });

  describe("with the exact totals of a bill's cards", () => {
    const bill = (values: Partial<StatementReading> = {}) =>
      readingProblems({
        ...{ ...reading, account_type: "card", opening_balance: "-100.00", closing_balance: "-73.45" },
        card_totals: { totals: ["-120.00", "-3.47"], left_out: ["100.00", "50.00"] },
        payments: ["100.00", "50.00", "-120.00", "-5.47", "2.00"].map((amount) => ({ ...payment, amount })),
        ...values,
      });
    const notAdding = "The payments without those left out don't add up to the totals of the cards.";
    const notRounded =
      "The opening balance and the payments don't add up to the closing balance, also if they are rounded to the nearest 5 centimes.";

    it("accepts a closing balance that is only rounded, or exact", () => {
      expect(bill()).toEqual([]);
      const payments = ["100.00", "50.00", "-123.45"].map((amount) => ({ ...payment, amount }));
      expect(bill({ card_totals: { totals: ["-123.45"], left_out: ["100.00", "50.00"] }, payments })).toEqual([]);
    });

    it.each([
      ["another total", { card_totals: { totals: ["-123.46"], left_out: ["100.00", "50.00"] } }, notAdding],
      [
        "a payment left out that isn't there",
        { card_totals: { totals: ["-123.47"], left_out: ["150.00"] } },
        notAdding,
      ],
      ["one payment left out twice", { card_totals: { totals: ["-73.47"], left_out: ["50.00", "50.00"] } }, notAdding],
      ["a larger difference", { closing_balance: "-73.50" }, notRounded],
      ["another currency", { currency: "EUR" }, notRounded],
      ["another account", { account_type: "everyday" as const }, notRounded],
      [
        "totals without an opening balance",
        { opening_balance: null },
        "Give the totals of the cards only for a bill that prints the opening balance.",
      ],
      [
        "both kinds of total",
        { total_before_rounding: "-73.47" },
        "Give either the total before rounding or the totals of the cards.",
      ],
    ])("refuses %s", (_what, values, problem) => {
      expect(bill(values)).toEqual([problem]);
    });
  });

  it("notices wrong dates", () => {
    expect(readingProblems({ ...reading, period_start: "2026-11-06" })).toEqual([
      "A payment is outside the period: number 1, 2, 3.",
    ]);
    expect(
      readingProblems({ ...reading, period_start: "2026-12-01", payments: [], closing_balance: "1000.00" }),
    ).toEqual(["The period ends before it starts."]);
  });

  it("wants a payee to be in the payment's text", () => {
    const payments = reading.payments.map((other) => ({ ...other, payee: "Somebody Else" }));
    expect(readingProblems({ ...reading, payments })).toEqual([
      "A payee isn't part of its payment's text, letter by letter: number 1, 2, 3.",
    ]);
  });

  it("refuses a period that isn't over yet, but not one that is where the bank is", () => {
    expect(readingProblems(reading, "2026-11-29")).toEqual([]);
    expect(readingProblems(reading, "2026-11-28")).toEqual(["The period ends in the future."]);
  });

  it("wants either complete account numbers or the last digits", () => {
    const either = ["Give either the complete account numbers, or the last four digits if none is complete."];
    expect(readingProblems({ ...reading, account_last_digits: "1234" })).toEqual(either);
    expect(readingProblems({ ...reading, account_numbers: [] })).toEqual(either);
    expect(readingProblems({ ...reading, account_numbers: [], account_last_digits: "1234" })).toEqual([]);
    expect(readingProblems({ ...reading, account_numbers: ["CHF 1234 A"] })).toEqual([
      "An account number is too short to be complete.",
    ]);
  });
});

describe("statementReading", () => {
  it.each(["../Private", "a/b", ".", "Bank\n", ""])("refuses %j as a bank, which would change the folder", (bank) => {
    expect(statementReading.safeParse({ ...reading, bank }).success).toBe(false);
  });

  it.each(["XXXX XXXX XXXX 1234", "1111 **** **** 1234"])("refuses %j as a complete number", (number) => {
    expect(statementReading.safeParse({ ...reading, account_numbers: [number] }).success).toBe(false);
  });
});

describe("amountsToFind", () => {
  it("lists each amount without its sign and without zero, as often as there are payments of it", () => {
    const payments = [{ amount: "20.00" }, { amount: "-20.00" }, { amount: "5.00" }];
    expect([...amountsToFind({ opening: "0.00", beforeRounding: null, closing: "5.00", payments })]).toEqual([
      [BigInt(2000), 2],
      [BigInt(500), 1],
    ]);
  });

  it("wants a rounded total and the exact one besides the payments and the opening balance", () => {
    const payments = [{ amount: "-20.02" }, { amount: "20.00" }];
    const found = amountsToFind({ opening: "-20.00", beforeRounding: "-20.02", closing: "-20.00", payments });
    expect([...found]).toEqual([
      [BigInt(2002), 2],
      [BigInt(2000), 2],
    ]);
  });
});

it("leaves out as many payments of a part as another account has on the day", () => {
  const moved = (...amounts: string[]) => amounts.map((amount) => ({ day: "2026-11-15", amount }));
  const account = { payments: moved("-200.00") };
  const pot = { isPart: true, payments: moved("200.00", "200.00", "5.00") };
  expect(withoutTransfersOfParts<Parameters<typeof withoutTransfersOfParts>[0][number]>([account, pot])).toEqual([
    account,
    { ...pot, payments: moved("200.00", "5.00") },
  ]);
});
