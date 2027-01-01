import { expect, it } from "vitest";
import { familyBalances, type PersonalFlow } from "./family-balances";

const people = { anna: "Anna", beat: "Beat", cora: "Cora" };
type Id = keyof typeof people;
const flow = (from: Id, to: Id, sum: string, day = "2026-11-10", currency = "CHF"): PersonalFlow => ({
  from: { id: from, name: people[from] },
  to: { id: to, name: people[to] },
  day,
  currency,
  sum,
});
const rates = [
  { day: "2026-11-09", perEuro: { CHF: "0.94" } },
  { day: "2026-11-30", perEuro: { CHF: "0.95" } },
];

it("adds up each direction, and says who gave more", () => {
  const flows = [
    flow("anna", "beat", "100.00"),
    flow("beat", "anna", "250.00", "2026-11-12"),
    flow("anna", "beat", "20.50"),
  ];
  const [balance, ...others] = familyBalances(flows, "anna", "CHF", []);
  expect(others).toEqual([]);
  expect(balance?.people.map(({ id }) => id)).toEqual(["anna", "beat"]);
  expect(balance?.given.map(({ converted }) => converted)).toEqual(["120.50", "250.00"]);
  expect(balance?.more).toMatchObject({ from: { id: "beat" }, to: { id: "anna" }, converted: "129.50" });
  expect(balance?.flows.map(({ day }) => day)).toEqual(["2026-11-12", "2026-11-10", "2026-11-10"]);
});

it("converts each with the rate of its day, and keeps the original sums", () => {
  const flows = [
    flow("anna", "beat", "200.00", "2026-11-10", "EUR"),
    flow("beat", "anna", "80.00", "2026-11-30", "EUR"),
  ];
  const [balance] = familyBalances(flows, "beat", "CHF", rates);
  expect(balance?.given).toEqual([
    { converted: "76.00", sums: [{ currency: "EUR", sum: "80.00" }] },
    { converted: "188.00", sums: [{ currency: "EUR", sum: "200.00" }] },
  ]);
  expect(balance?.more).toMatchObject({
    from: { id: "anna" },
    converted: "112.00",
    sums: [{ currency: "EUR", sum: "120.00" }],
  });
});

it("says nothing about the difference if there is none, or without a rate", () => {
  const [even] = familyBalances([flow("anna", "beat", "5.00"), flow("beat", "anna", "5.00")], "anna", "CHF", []);
  expect(even?.more).toBeNull();
  expect(even?.given[0].converted).toBe("5.00");
  const mixed = [flow("anna", "beat", "5.00"), flow("anna", "beat", "7.00", "2026-11-10", "EUR")];
  const [unknown] = familyBalances(mixed, "anna", "CHF", []);
  expect(unknown?.more).toBeNull();
  expect(unknown?.given[0]).toEqual({
    converted: null,
    sums: [
      { currency: "CHF", sum: "5.00" },
      { currency: "EUR", sum: "7.00" },
    ],
  });
});

it("keeps each two people apart, the viewer's own first", () => {
  const flows = [flow("beat", "anna", "1.00"), flow("cora", "beat", "2.00"), flow("anna", "cora", "3.00")];
  const pairs = familyBalances(flows, "cora", "CHF", []).map((balance) => balance.people.map(({ id }) => id));
  expect(pairs).toEqual([
    ["cora", "anna"],
    ["cora", "beat"],
    ["anna", "beat"],
  ]);
});
