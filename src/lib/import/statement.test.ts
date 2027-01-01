import { describe, expect, it } from "vitest";
import { amountsToFind, readingProblems as problemsOn, statementReading, type StatementReading } from "./statement";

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

  it("notices a difference of one cent", () => {
    expect(readingProblems({ ...reading, closing_balance: "4404.91" })).toEqual([
      "The opening balance and the payments don't add up to the closing balance.",
    ]);
  });

  it("notices wrong dates", () => {
    expect(readingProblems({ ...reading, period_start: "2026-11-06" })).toEqual(["A payment is outside the period."]);
    expect(
      readingProblems({ ...reading, period_start: "2026-12-01", payments: [], closing_balance: "1000.00" }),
    ).toEqual(["The period ends before it starts."]);
  });

  it("wants a payee to be in the payment's text", () => {
    const payments = reading.payments.map((other) => ({ ...other, payee: "Somebody Else" }));
    expect(readingProblems({ ...reading, payments })).toEqual(["A payee isn't part of its payment's text."]);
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
    expect([...amountsToFind({ opening: "0.00", closing: "5.00", payments })]).toEqual([
      [BigInt(2000), 2],
      [BigInt(500), 1],
    ]);
  });
});
