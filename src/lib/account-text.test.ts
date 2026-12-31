import { expect, it } from "vitest";
import { accountLine, accountName, describeChange } from "./account-text";
import { getMessages } from "./i18n";

const de = getMessages("de");
const names = new Map([
  ["b", "Beat"],
  ["a", "Anna"],
]);
const account = { bank: "Musterbank", type: "savings", lastDigits: "1234", currency: "CHF" } as const;

it("shows the type until somebody chooses a name, which then moves to the second line", () => {
  expect(accountName({ ...account, name: null }, de)).toBe("Sparkonto");
  expect(accountLine({ ...account, name: null }, de)).toBe("Musterbank ·· 1234 · CHF");
  expect(accountName({ ...account, name: "Ferien" }, de)).toBe("Ferien");
  expect(accountLine({ ...account, name: "Ferien" }, de)).toBe("Sparkonto · Musterbank ·· 1234 · CHF");
});

it("says in words what a change did", () => {
  expect(
    describeChange(
      {
        before: { name: null, type: "other", visibility: "private", holders: ["b"] },
        after: { name: "Ferien", type: "savings", visibility: "shared", holders: ["b", "a"] },
      },
      names,
      de,
    ),
  ).toEqual([
    "Name: Ferien (vorher: kein eigener Name)",
    "Art: Sparkonto (vorher: Konto)",
    "Inhaber: Anna und Beat (vorher: Beat)",
    "Sichtbarkeit: Geteilt (vorher: Privat)",
  ]);
});

it("also tells that a name was taken away", () => {
  expect(describeChange({ before: { name: "Ferien" }, after: { name: null } }, names, de)).toEqual([
    "Name: kein eigener Name (vorher: Ferien)",
  ]);
});

it("doesn't leave out a holder whom the reader can't see", () => {
  expect(describeChange({ before: { holders: ["a", "x"] }, after: { holders: ["a"] } }, names, de)).toEqual([
    "Inhaber: Anna (vorher: Anna und eine Person, die du nicht siehst)",
  ]);
});
