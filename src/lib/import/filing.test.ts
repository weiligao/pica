import { describe, expect, it } from "vitest";
import { isNumbered, otherFiling, sharedFiling, statementFiling } from "./filing";

describe("statementFiling", () => {
  const nameOf = (firstDay: string, lastDay: string) =>
    statementFiling("Musterbank", "Privatkonto 1234 CHF", { kind: "movements", firstDay, lastDay }).name;

  it.each([
    ["month", "2026-11-01", "2026-11-30"],
    ["month that starts on the last day of the one before", "2026-10-31", "2026-11-30"],
    ["February in a leap year", "2028-02-01", "2028-02-29"],
    ["quarter", "2026-04-01", "2026-06-30"],
    ["year", "2026-01-01", "2026-12-31"],
    ["year that starts on the last day of the one before", "2025-12-31", "2026-12-31"],
  ])("names a %s by its last day", (_, firstDay, lastDay) => {
    expect(nameOf(firstDay, lastDay)).toBe(`${lastDay} Musterbank Privatkonto 1234 CHF Kontoauszug.pdf`);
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
    expect(nameOf(firstDay, lastDay)).toBe(`${lastDay} Musterbank Privatkonto 1234 CHF Kontoauszug ab ${firstDay}.pdf`);
  });
});

it("names what a depot held by its day", () => {
  const day = { kind: "holdings", firstDay: "2026-11-30", lastDay: "2026-11-30" } as const;
  expect(statementFiling("Musterbank", "Wertschriftendepot 7777 CHF", day)).toEqual({
    name: "2026-11-30 Musterbank Wertschriftendepot 7777 CHF Depotauszug.pdf",
    folder: "Banken/Musterbank/Wertschriftendepot 7777 CHF/2026",
  });
});

it.each([
  ["Pensionskasse 4567 CHF", "Vorsorgeausweis"],
  ["Vorsorgekonto 5678 EUR", "Vorsorgeausweis"],
  ["Lebensversicherung CHF", "Versicherungsauszug"],
])("names what %s was worth a %s", (label, name) => {
  const day = { kind: "value", firstDay: "2027-01-01", lastDay: "2027-01-01" } as const;
  expect(statementFiling("Musterkasse", label, day).name).toBe(`2027-01-01 Musterkasse ${label} ${name}.pdf`);
});

it("names what a loan's document says an interest statement", () => {
  const day = { kind: "loan", firstDay: "2026-12-10", lastDay: "2026-12-10" } as const;
  expect(statementFiling("Musterbank", "Hypothek 8888 CHF", day).name).toBe(
    "2026-12-10 Musterbank Hypothek 8888 CHF Zinsabrechnung.pdf",
  );
});

describe("otherFiling", () => {
  const terms = { kind: "terms", title: "AGB", sender: "Musterbank", isBank: true, day: "2026-03-01" } as const;
  const account = { bank: "Musterbank", fileLabel: "Privatkonto 1234 CHF" };

  it("puts a bank's document with the bank, or with its account", () => {
    expect(otherFiling(terms, null, "a.PDF")).toEqual({
      name: "2026-03-01 Musterbank AGB.pdf",
      folder: "Banken/Musterbank/Dokumente/2026",
    });
    expect(otherFiling(terms, account, "a.pdf").folder).toBe("Banken/Musterbank/Privatkonto 1234 CHF/Dokumente/2026");
  });

  it("puts the others by kind, or by sender", () => {
    const other = { ...terms, title: "Beleg", sender: "Beispiel AG", isBank: false };
    const folder = (kind: Parameters<typeof otherFiling>[0]["kind"], isBank = false) =>
      otherFiling({ ...other, kind, isBank }, null, "a.jpg").folder;
    expect(folder("salary_slip")).toBe("Lohn/2026");
    expect(folder("invoice")).toBe("Rechnungen/2026");
    expect(folder("contract")).toBe("Dokumente/Beispiel AG/2026");
    expect(folder("tax_certificate", true)).toBe("Steuern/2026");
    expect(folder("state_pension")).toBe("Vorsorge/2026");
  });

  it.each(["property", "rental_contract"] as const)("puts a %s with the others, whoever sent it", (kind) => {
    for (const [isBank, of] of [
      [false, null],
      [true, null],
      [true, account],
    ] as const) {
      expect(otherFiling({ ...terms, kind, isBank }, of, "a.pdf").folder).toBe("Immobilien/2026");
    }
  });

  it.each(["trade", "dividend"] as const)("puts a %s with its depot, or with the bank", (kind) => {
    const depot = { bank: "Musterbank", fileLabel: "Wertschriftendepot 7777 CHF" };
    expect(otherFiling({ ...terms, kind }, depot, "a.pdf").folder).toBe(
      "Banken/Musterbank/Wertschriftendepot 7777 CHF/Dokumente/2026",
    );
    expect(otherFiling({ ...terms, kind }, null, "a.pdf").folder).toBe("Banken/Musterbank/Dokumente/2026");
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
  const day = { kind: "loan", lastDay: "2026-12-10" } as const;
  const place = sharedFiling("Musterbank", ["Hypothek 9999 CHF", "Hypothek 8888 CHF"], day);
  expect(place).toEqual({
    name: "2026-12-10 Musterbank Hypothek 8888 CHF und weitere Zinsabrechnung.pdf",
    folder: "Banken/Musterbank/Mehrere Konten/2026",
  });
  expect(sharedFiling("Musterbank", ["Hypothek 8888 CHF", "Hypothek 9999 CHF"], day)).toEqual(place);
});
