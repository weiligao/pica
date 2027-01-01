import { describe, expect, it } from "vitest";
import {
  latestUpTo,
  parseAmount,
  parseShare,
  problemWith,
  sharesOfDebt,
  split,
  swissToday,
  type OwnedShare,
} from "./properties";

const of = (numerator: number, denominator: number) => ({ numerator, denominator });
const person = (id: string) => ({ id, name: id, isFamily: true });
const owned = (id: string, numerator: number, denominator: number): OwnedShare => ({
  owner: person(id),
  ...of(numerator, denominator),
});

it.each([
  ["1/3", of(1, 3)],
  [" 2 / 4 ", of(1, 2)],
  ["50 %", of(1, 2)],
  ["33,5%", of(67, 200)],
  ["100", of(1, 1)],
  ["1/1000000", of(1, 1_000_000)],
  ["0/2", null],
  ["3/2", null],
  ["1/0", null],
  ["0", null],
  ["101", null],
  ["1/1000001", null],
  ["-50", null],
  ["die Hälfte", null],
  ["", null],
])("reads the share %j", (typed, share) => {
  expect(parseShare(typed)).toEqual(share);
});

it.each([
  ["850000", "850000.00"],
  ["1'250'000", "1250000.00"],
  ["1’250’000.5", "1250000.50"],
  ["1.250.000,50", "1250000.50"],
  ["1 250 000", "1250000.00"],
  ["1.250", "1250.00"],
  ["1250.75", "1250.75"],
  ["1.250.5", null],
  ["1'25", null],
  ["-5", null],
  ["1234567890123", null],
  ["viel", null],
  ["", null],
])("reads the amount %j", (typed, amount) => {
  expect(parseAmount(typed)).toBe(amount);
});

describe("split", () => {
  const amounts = (amount: string, ...shares: { numerator: number; denominator: number }[]) =>
    split(amount, shares).map((part) => part.amount);

  it("gives parts that add up to the amount, to the cent", () => {
    expect(amounts("100.00", of(1, 3), of(1, 3), of(1, 3))).toEqual(["33.33", "33.33", "33.34"]);
    expect(amounts("-100.00", of(1, 3), of(1, 3), of(1, 3))).toEqual(["-33.33", "-33.33", "-33.34"]);
    expect(amounts("0.01", of(1, 2), of(1, 2))).toEqual(["0.00", "0.01"]);
    expect(amounts("999999999999.99", of(1, 1))).toEqual(["999999999999.99"]);
    expect(amounts("1000.00", of(1, 2), of(3, 10), of(1, 5))).toEqual(["500.00", "300.00", "200.00"]);
  });
});

it("says why shares can't be saved", () => {
  const anna = { user: "anna" };
  expect(problemWith([{ owner: anna, ...of(1, 1) }])).toBeNull();
  expect(problemWith([1, 2, 3].map((i) => ({ owner: { user: String(i) }, ...of(1, 3) })))).toBeNull();
  expect(problemWith([{ owner: anna, ...of(1, 2) }])).toBe("sum");
  expect(problemWith([])).toBe("sum");
  expect(problemWith([anna, anna].map((owner) => ({ owner, ...of(1, 2) })))).toBe("twice");
});

it("finds what counts on a day, whatever the order", () => {
  const rows = ["2026-03-01", "2020-01-01", "2026-06-01"];
  const on = (day: string) => latestUpTo(rows, day, (row) => row);
  expect(on("2026-06-01")).toBe("2026-06-01");
  expect(on("2026-05-31")).toBe("2026-03-01");
  expect(on("2019-12-31")).toBeNull();
});

it("divides a debt as its document says, or like the property while that isn't clear", () => {
  const ownership = [owned("anna", 1, 1)];
  const anna = { name: "Anna Muster", ...of(1, 4), person: person("anna") };
  const beat = { name: "Beat Muster", ...of(3, 4), person: person("beat") };
  expect(sharesOfDebt([anna, beat], ownership)).toEqual([owned("anna", 1, 4), owned("beat", 3, 4)]);
  expect(sharesOfDebt([anna, { ...beat, person: null }], ownership)).toBe(ownership);
  expect(sharesOfDebt([{ ...anna, numerator: null, denominator: null }], ownership)).toBe(ownership);
  expect(sharesOfDebt([], ownership)).toBe(ownership);
});

it("knows the day in Switzerland, also shortly after midnight", () => {
  expect(swissToday(new Date("2026-12-31T22:59:00Z"))).toBe("2026-12-31");
  expect(swissToday(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
});
