import { describe, expect, it } from "vitest";
import { findTransfers, oneSided, type TransferSide } from "./transfers";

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
  const far = side("far", "80.00", { day: "2026-11-06" });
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

describe("transfers with one side missing", () => {
  const ACCOUNTS = [
    { id: "a", type: "everyday", lastDigits: "1234", currency: "CHF", balanceDay: "2026-11-30" },
    { id: "b", type: "savings", lastDigits: "5678", currency: "CHF", balanceDay: "2026-10-31" },
    { id: "c", type: "time_deposit", lastDigits: "9012", currency: "CHF", balanceDay: "2026-12-04" },
  ];
  const sent = {
    ...{ id: "1", accountId: "a", currency: "CHF", day: "2026-11-06", amount: "-500.00", isChosen: false },
    ...{ text: "Übertrag …5678", category: "own_transfer" as const },
  };
  const found = (
    payment: Partial<Parameters<typeof oneSided>[0][number]>,
    accounts = ACCOUNTS,
    paired: string[] = [],
  ) => oneSided([{ ...sent, ...payment }], accounts, new Set(paired)).map(({ other }) => other?.id ?? null);
  const withSavingsUntil = (balanceDay: string | null) =>
    ACCOUNTS.map((each) => (each.id === "b" ? { ...each, balanceDay } : each));

  it("are those to an account whose statements don't go that far", () => {
    expect(found({})).toEqual(["b"]);
    expect(found({ amount: "500.00", category: null })).toEqual(["b"]);
    expect(oneSided([sent], withSavingsUntil(null), new Set())).toHaveLength(1);
    // Booked there up to a few days later.
    expect(oneSided([sent], withSavingsUntil("2026-11-08"), new Set())).toHaveLength(1);
    expect(oneSided([sent], withSavingsUntil("2026-11-30"), new Set())).toEqual([]);
  });

  it("aren't those with a known other side, another category or another number", () => {
    expect(found({}, ACCOUNTS, ["1"])).toEqual([]);
    expect(found({ category: "shopping" })).toEqual([]);
    expect(found({ text: "Übertrag …4321" })).toEqual([]);
    expect(found({ text: "Auftrag 156789" })).toEqual([]);
    expect(found({ currency: "EUR" })).toEqual([]);
  });

  it("are also what was put into a time deposit, from any account", () => {
    const putAside = { accountId: "c", day: "2026-12-04", amount: "500.00", text: "Neuanlage", category: null };
    expect(found(putAside)).toEqual([null]);
    expect(found({ ...putAside, amount: "-500.00" })).toEqual([]);
    expect(found({ ...putAside, category: "investment_income" })).toEqual([]);
  });
});
