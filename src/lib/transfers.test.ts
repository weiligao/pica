import { expect, it } from "vitest";
import { findTransfers, type TransferSide } from "./transfers";

const side = (id: string, amount: string, other: Partial<TransferSide> = {}): TransferSide => ({
  id,
  accountId: id,
  currency: "CHF",
  day: "2026-11-10",
  amount,
  category: null,
  isChosen: false,
  ...other,
});
const pairs = (...payments: TransferSide[]) => Object.fromEntries(findTransfers(payments));

it("leads from each side to the other, whichever was booked first", () => {
  expect(pairs(side("a", "-500.00", { day: "2026-11-10" }), side("b", "500.00", { day: "2026-11-05" }))).toEqual({
    a: "b",
    b: "a",
  });
});

it.each([
  ["another amount", { amount: "500.01" }],
  ["another currency", { currency: "EUR" }],
  ["the same account", { accountId: "a" }],
  ["the same direction", { amount: "-500.00" }],
  ["six days later", { day: "2026-11-16" }],
])("finds none with %s", (_, other) => {
  expect(pairs(side("a", "-500.00", { category: "own_transfer" }), side("b", "500.00", other))).toEqual({});
});

it("needs a category that says so on one side, or none on both", () => {
  const out = (category: TransferSide["category"]) => side("a", "-50.00", { category });
  const back = (category: TransferSide["category"]) => side("b", "50.00", { category });
  expect(pairs(out("groceries"), back(null))).toEqual({});
  expect(pairs(out("groceries"), back("income"))).toEqual({});
  expect(pairs(out("card_settlement"), back("income"))).toEqual({ a: "b", b: "a" });
  expect(pairs(out(null), back("family_transfer"))).toEqual({ a: "b", b: "a" });
});

it("leaves out a payment for which a person chose another category", () => {
  const to = side("b", "50.00", { category: "own_transfer" });
  expect(pairs(side("a", "-50.00", { category: "groceries", isChosen: true }), to)).toEqual({});
  expect(pairs(side("a", "-50.00", { category: "own_transfer", isChosen: true }), to)).toEqual({ a: "b", b: "a" });
});

it("gives each payment one other side: the one that is named, then the nearest day", () => {
  const near = side("near", "80.00", { day: "2026-11-11" });
  const far = side("far", "80.00", { day: "2026-11-13" });
  expect(pairs(side("a", "-80.00"), far, near)).toEqual({ a: "near", near: "a" });
  expect(pairs(side("a", "-80.00"), near, { ...far, category: "own_transfer" })).toEqual({ a: "far", far: "a" });
  expect(pairs(side("a", "-80.00"), side("b", "-80.00", { day: "2026-11-12" }), near, far)).toEqual({
    a: "near",
    near: "a",
    b: "far",
    far: "b",
  });
});

it("finds the same whatever the order", () => {
  const all = [side("a", "-80.00"), side("b", "-80.00"), side("c", "80.00"), side("d", "80.00")];
  expect(pairs(...all.toReversed())).toEqual(pairs(...all));
});
