import { describe, expect, it } from "vitest";
import { isNumbered, otherFiling } from "./filing";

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
