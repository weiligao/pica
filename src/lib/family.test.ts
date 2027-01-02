import { describe, expect, it } from "vitest";
import { byHolder, likelyHolder, totals } from "./family";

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

it("lists the other people by name", () => {
  const accounts = ["Zoe", "Özge", "Beat", "Anna"].map((name) => ({ holder: { id: name, name } }));
  expect(byHolder(accounts, "Beat").map(({ holder }) => holder?.name)).toEqual(["Beat", "Anna", "Özge", "Zoe"]);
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
