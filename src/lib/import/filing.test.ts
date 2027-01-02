import { describe, expect, it } from "vitest";
import { isNumbered, otherFiling, sharedFiling, statementFiling } from "./filing";

describe("statementFiling", () => {
  const nameOf = (firstDay: string, lastDay: string) =>
    statementFiling("Musterbank", "Checking account 1234 CHF", { kind: "movements", firstDay, lastDay }).name;

  it.each([
    ["month", "2026-11-01", "2026-11-30"],
    ["month that starts on the last day of the one before", "2026-10-31", "2026-11-30"],
    ["February in a leap year", "2028-02-01", "2028-02-29"],
    ["quarter", "2026-04-01", "2026-06-30"],
    ["year", "2026-01-01", "2026-12-31"],
    ["year that starts on the last day of the one before", "2025-12-31", "2026-12-31"],
  ])("names a %s by its last day", (_, firstDay, lastDay) => {
    expect(nameOf(firstDay, lastDay)).toBe(`${lastDay} Musterbank Checking account 1234 CHF Account statement.pdf`);
  });

  it.each([
    ["some days", "2026-03-17", "2026-05-04"],
    ["part of a month", "2026-11-17", "2026-11-30"],
    ["a month that ends early", "2026-11-01", "2026-11-29"],
    ["two months", "2026-10-01", "2026-11-30"],
    ["three months that aren't a quarter", "2026-09-01", "2026-11-30"],
    ["twelve months that aren't a year", "2025-07-01", "2026-06-30"],
    ["a single day", "2026-11-30", "2026-11-30"],
  ])("adds the first day for %s", (_, firstDay, lastDay) => {
    expect(nameOf(firstDay, lastDay)).toBe(
      `${lastDay} Musterbank Checking account 1234 CHF Account statement from ${firstDay}.pdf`,
    );
  });
});

it("names what a depot held by its day", () => {
  const day = { kind: "holdings", firstDay: "2026-11-30", lastDay: "2026-11-30" } as const;
  expect(statementFiling("Musterbank", "Securities account 7777 CHF", day)).toEqual({
    name: "2026-11-30 Musterbank Securities account 7777 CHF Portfolio statement.pdf",
    folder: "Banks/Musterbank/Securities account 7777 CHF/2026",
  });
});

it.each([
  ["Pension fund 4567 CHF", "Pension certificate"],
  ["Pension account 5678 EUR", "Pension certificate"],
  ["Life insurance CHF", "Insurance statement"],
])("names what %s was worth a %s", (label, name) => {
  const day = { kind: "value", firstDay: "2027-01-01", lastDay: "2027-01-01" } as const;
  expect(statementFiling("Musterkasse", label, day).name).toBe(`2027-01-01 Musterkasse ${label} ${name}.pdf`);
});

it("names what a loan's document says an interest statement", () => {
  const day = { kind: "loan", firstDay: "2026-12-10", lastDay: "2026-12-10" } as const;
  expect(statementFiling("Musterbank", "Mortgage 8888 CHF", day).name).toBe(
    "2026-12-10 Musterbank Mortgage 8888 CHF Interest statement.pdf",
  );
});

describe("otherFiling", () => {
  const terms = { kind: "terms", title: "AGB", sender: "Musterbank", isBank: true, day: "2026-03-01" } as const;
  const account = { bank: "Musterbank", fileLabel: "Checking account 1234 CHF" };

  it("puts a bank's document with the bank, or with its account", () => {
    expect(otherFiling(terms, null, "a.PDF")).toEqual({
      name: "2026-03-01 Musterbank AGB.pdf",
      folder: "Banks/Musterbank/Documents/2026",
    });
    expect(otherFiling(terms, account, "a.pdf").folder).toBe(
      "Banks/Musterbank/Checking account 1234 CHF/Documents/2026",
    );
  });

  it("puts the others by kind, or by sender", () => {
    const other = { ...terms, title: "Beleg", sender: "Beispiel AG", isBank: false };
    const folder = (kind: Parameters<typeof otherFiling>[0]["kind"], isBank = false) =>
      otherFiling({ ...other, kind, isBank }, null, "a.jpg").folder;
    expect(folder("salary_slip")).toBe("Salary/2026");
    expect(folder("invoice")).toBe("Invoices/2026");
    expect(folder("contract")).toBe("Documents/Beispiel AG/2026");
    expect(folder("insurance_policy")).toBe("Documents/Beispiel AG/2026");
    expect(folder("reimbursement")).toBe("Documents/Beispiel AG/2026");
    expect(folder("tax_certificate", true)).toBe("Taxes/2026");
    expect(folder("tax_assessment")).toBe("Taxes/2026");
    expect(folder("state_pension")).toBe("Pensions/2026");
  });

  it("adds the account's last digits, except in the account's own folder", () => {
    const certificate = { ...terms, kind: "tax_certificate", title: "Tax certificate", lastDigits: "1234" } as const;
    expect(otherFiling(certificate, account, "a.pdf")).toEqual({
      name: "2026-03-01 Musterbank Tax certificate 1234.pdf",
      folder: "Taxes/2026",
    });
    expect(otherFiling({ ...terms, lastDigits: "1234" }, null, "a.pdf").name).toBe(
      "2026-03-01 Musterbank AGB 1234.pdf",
    );
    expect(otherFiling({ ...terms, lastDigits: "1234" }, account, "a.pdf").name).toBe("2026-03-01 Musterbank AGB.pdf");
  });

  it.each(["property", "rental_contract"] as const)("puts a %s with the others, whoever sent it", (kind) => {
    for (const [isBank, of] of [
      [false, null],
      [true, null],
      [true, account],
    ] as const) {
      expect(otherFiling({ ...terms, kind, isBank }, of, "a.pdf").folder).toBe("Properties/2026");
    }
  });

  it.each(["trade", "dividend"] as const)("puts a %s with its depot, or with the bank", (kind) => {
    const depot = { bank: "Musterbank", fileLabel: "Securities account 7777 CHF" };
    expect(otherFiling({ ...terms, kind }, depot, "a.pdf").folder).toBe(
      "Banks/Musterbank/Securities account 7777 CHF/Documents/2026",
    );
    expect(otherFiling({ ...terms, kind }, null, "a.pdf").folder).toBe("Banks/Musterbank/Documents/2026");
  });

  it("keeps the kind of file, if its name says one", () => {
    expect(otherFiling(terms, null, "a.jpg").name).toMatch(/AGB\.jpg$/);
    expect(otherFiling(terms, null, "scan").name).toMatch(/AGB$/);
    expect(otherFiling(terms, null, "a.b/c").name).toMatch(/AGB$/);
  });
});

it("knows a name with a number from another name", () => {
  expect(isNumbered("a.b (2).pdf", "a.b.pdf")).toBe(true);
  expect(isNumbered("scan (12)", "scan")).toBe(true);
  for (const name of ["a.b.pdf", "a.b (x).pdf", "a.b ().pdf", "a (2).pdf", "a.b (2).jpg"]) {
    expect(isNumbered(name, "a.b.pdf")).toBe(false);
  }
});

it("files a document with several accounts next to none of them, by the same name in any order", () => {
  const day = { kind: "loan", firstDay: "2026-12-10", lastDay: "2026-12-10" } as const;
  const place = sharedFiling("Musterbank", ["Mortgage 9999 CHF", "Mortgage 8888 CHF"], day);
  expect(place).toEqual({
    name: "2026-12-10 Musterbank Mortgage 8888 CHF and others Interest statement.pdf",
    folder: "Banks/Musterbank/Several accounts/2026",
  });
  expect(sharedFiling("Musterbank", ["Mortgage 8888 CHF", "Mortgage 9999 CHF"], day)).toEqual(place);
});
