import { describe, expect, it } from "vitest";
import { amountsToFind, filingOf, readingProblems, statementReading, type StatementReading } from "./statement";

const reading: StatementReading = {
  bank: "Musterbank",
  account_last_digits: "1234",
  currency: "CHF",
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  opening_balance: "1000.00",
  closing_balance: "4404.90",
  payments: [
    { date: "2026-11-05", amount: "5250.50" },
    { date: "2026-11-12", amount: "-1800.00" },
    { date: "2026-11-20", amount: "-45.60" },
  ],
};

describe("readingProblems", () => {
  it("accepts a statement that adds up", () => {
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
});

describe("amountsToFind", () => {
  it("lists each amount once, without its sign and without zero", () => {
    expect(
      amountsToFind({
        ...reading,
        opening_balance: "0.00",
        closing_balance: "0.00",
        payments: [
          { date: "2026-11-05", amount: "20.00" },
          { date: "2026-11-05", amount: "-20.00" },
        ],
      }),
    ).toEqual([BigInt(2000)]);
  });
});

describe("filingOf", () => {
  it("names the file by its period, bank and account", () => {
    expect(filingOf(reading)).toEqual({ name: "2026-11-30 Musterbank 1234 CHF.pdf", folder: "Statements/Musterbank" });
  });

  it.each(["../Private", "a/b", ".", "Bank\n", ""])("refuses %j as a bank, which would change the folder", (bank) => {
    expect(statementReading.safeParse({ ...reading, bank }).success).toBe(false);
  });
});
