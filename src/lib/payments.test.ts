import { expect, it } from "vitest";
import { searchWords } from "./payments";

it("splits a search into words", () => {
  expect(searchWords("  Laden  Ecke ")).toEqual([
    { word: "Laden", amount: null },
    { word: "Ecke", amount: null },
  ]);
  expect(searchWords(" ")).toEqual([]);
});

it.each([
  ["45.60", "45.60"],
  ["-45,6", "45.6"],
  ["1'800", "1800"],
  ["5’250.50", "5250.50"],
  ["45.605", null],
  ["2026-11-02", null],
  ["1.800,50", null],
  ["A4", null],
])("reads %s as the amount %s", (word, amount) => {
  expect(searchWords(word)).toEqual([{ word, amount }]);
});
