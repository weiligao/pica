import { describe, expect, it } from "vitest";
import type { AccountType } from "./accounts";
import { byBank, byHolder, inListOrder, likelyHolder, totals } from "./family";

const anna = { id: "anna", name: "Anna" };
const beat = { id: "beat", name: "Beat" };

it("lists the viewer's accounts first and the open ones last", () => {
  const accounts = [{ holder: null }, { holder: anna }, { holder: beat }, { holder: anna }];
  expect(byHolder(accounts, "beat").map(({ holder, accounts: own }) => [holder?.name, own.length])).toEqual([
    ["Beat", 1],
    ["Anna", 2],
    [undefined, 1],
  ]);
});

it("groups accounts by bank, by name, and keeps two banks with the same name apart", () => {
  const account = (id: string, bankId: string, bank: string) => ({
    ...{ id, bankId, bank },
    ...{ type: "savings" as const, name: null },
  });
  const accounts = [
    account("1", "m", "Musterbank"),
    account("2", "o", "Öffentliche Kasse"),
    account("3", "m", "Musterbank"),
    account("4", "b", "beispielbank"),
    account("5", "m2", "Musterbank"),
    account("6", "z", "Zweitbank"),
  ];
  expect(byBank(accounts).map(({ name, accounts: own }) => [name, own.map(({ id }) => id)])).toEqual([
    ["beispielbank", ["4"]],
    ["Musterbank", ["1", "3"]],
    ["Musterbank", ["5"]],
    ["Öffentliche Kasse", ["2"]],
    ["Zweitbank", ["6"]],
  ]);
});

it("lists accounts by person, then bank", () => {
  const account = (id: string, holder: typeof anna | null, bank: string) => ({
    ...{ id, holder, bank, bankId: bank },
    ...{ type: "savings" as const, name: null },
  });
  const accounts = [account("1", null, "A"), account("2", beat, "A"), account("3", anna, "B"), account("4", anna, "A")];
  expect(inListOrder(accounts, "beat").map(({ id }) => id)).toEqual(["2", "4", "3", "1"]);
});

it("sorts the accounts at a bank by type, then by name, and otherwise leaves their order", () => {
  const account = (id: string, type: AccountType, name: string | null) => ({ id, type, name, bankId: "m", bank: "M" });
  const accounts = [
    account("1", "mortgage", null),
    account("2", "savings", "Zelt"),
    account("3", "savings", "Öl"),
    account("4", "everyday", "Zusammen"),
    account("5", "savings", null),
    account("6", "savings", "Auto"),
    account("7", "savings", null),
  ];
  expect(byBank(accounts).flatMap(({ accounts: own }) => own.map(({ id }) => id))).toEqual([
    ...["4", "5", "7", "6", "3", "2", "1"],
  ]);
});

it("adds up each currency by itself, to the cent", () => {
  expect(
    totals([
      { currency: "CHF", balance: "9999999999.99" },
      { currency: "EUR", balance: "0.05" },
      { currency: "CHF", balance: "-10000000000.04" },
      { currency: "USD", balance: null },
    ]),
  ).toEqual([
    { currency: "CHF", sum: "-0.05" },
    { currency: "EUR", sum: "0.05" },
  ]);
});

describe("likelyHolder", () => {
  it.each([
    ["Frau Anna Muster", "anna"],
    ["MUSTER BEAT", "beat"],
    ["Anna und Beat Muster", null],
    ["Annabelle Muster", null],
    ["A. Muster", null],
    [null, null],
  ])("for %j is %j", (printed, id) => {
    expect(likelyHolder(printed, [anna, beat])).toBe(id);
  });
});

it("lists the other people by name", () => {
  const accounts = ["Zoe", "Özge", "Beat", "Anna"].map((name) => ({ holder: { id: name, name } }));
  expect(byHolder(accounts, "Beat").map(({ holder }) => holder?.name)).toEqual(["Beat", "Anna", "Özge", "Zoe"]);
});
