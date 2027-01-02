import { expect, it } from "vitest";
import { accountLine, accountName, shortNames } from "./account-text";
import { getMessages } from "./i18n";

const en = getMessages("en");
const account = { bank: "Musterbank", type: "savings", lastDigits: "1234", currency: "CHF" } as const;

it("shows the type until somebody chooses a name, which then moves to the second line", () => {
  expect(accountName({ ...account, name: null }, en)).toBe("Savings account");
  expect(accountLine({ ...account, name: null }, en)).toBe("Musterbank ·· 1234 · CHF");
  expect(accountName({ ...account, name: "Ferien" }, en)).toBe("Ferien");
  expect(accountLine({ ...account, name: "Ferien" }, en)).toBe("Savings account · Musterbank ·· 1234 · CHF");
});

it("leaves out the bank below a heading with its name", () => {
  expect(accountLine({ ...account, bank: null, name: null }, en)).toBe("·· 1234 · CHF");
  expect(accountLine({ ...account, bank: null, name: "Ferien" }, en)).toBe("Savings account ·· 1234 · CHF");
  expect(accountLine({ ...account, bank: null, name: null, lastDigits: "" }, en)).toBe("CHF");
});

it("leaves out the digits if no number is printed", () => {
  const fund = { ...account, name: null, type: "pension_fund", bank: "Musterkasse", lastDigits: "" } as const;
  expect(accountLine(fund, en)).toBe("Musterkasse · CHF");
  expect(shortNames([fund], en)).toEqual(["Pension fund"]);
});

it("names accounts shortly in a list, and in full if two would look the same", () => {
  const everyday = { name: null, type: "everyday", bank: "Musterbank", lastDigits: "1234", currency: "CHF" } as const;
  const inEuro = { ...everyday, currency: "EUR" };
  const savings = { ...everyday, name: "Ferien", type: "savings" } as const;
  expect(shortNames([everyday, inEuro, savings], getMessages("en"))).toEqual([
    "Everyday account · Musterbank ·· 1234 · CHF",
    "Everyday account · Musterbank ·· 1234 · EUR",
    "Ferien ·· 1234",
  ]);
});
