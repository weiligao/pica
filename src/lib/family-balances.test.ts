import { describe, expect, it } from "vitest";
import type { Rates, TotalCurrency } from "./currency";
import { combine, familyBalances as balancesOf, forOthers, type PersonalFlow } from "./family-balances";
import { inCurrency } from "./flows";

const people = { anna: "Anna", beat: "Beat", cora: "Cora" };
type Id = keyof typeof people;
const flow = (from: Id, to: Id, sum: string, day = "2026-11-10", currency = "CHF"): Omit<PersonalFlow, "cents"> => ({
  from: { id: from, name: people[from] },
  to: { id: to, name: people[to] },
  day,
  currency,
  sum,
});
const familyBalances = (
  flows: Omit<PersonalFlow, "cents">[],
  viewer: string,
  currency: TotalCurrency,
  rates: Rates[],
) => balancesOf(inCurrency(flows, currency, rates), viewer);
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

it("sees some people as one, without what they gave each other", () => {
  const all = (["anna", "beat", "cora"] as const).map((id) => ({ id, name: people[id] }));
  const flows = inCurrency(
    [
      flow("beat", "anna", "100.00"),
      flow("cora", "anna", "20.00"),
      flow("anna", "cora", "50.00"),
      flow("beat", "cora", "7.00"),
    ],
    "CHF",
    [],
  );
  const parents = combine(all, flows, ["cora", "beat"], "anna");
  expect(parents.people.map(({ name }) => name)).toEqual(["Anna", "Beat + Cora"]);
  const [balance, ...others] = balancesOf(parents.flows, parents.viewer);
  expect(others).toEqual([]);
  expect(balance?.people.map(({ name }) => name)).toEqual(["Anna", "Beat + Cora"]);
  expect(balance?.given.map(({ converted }) => converted)).toEqual(["50.00", "120.00"]);
  expect(balance?.more).toMatchObject({ from: { name: "Beat + Cora" }, converted: "70.00" });

  const own = combine(all, flows, ["anna", "cora"], "anna");
  expect(balancesOf(own.flows, own.viewer)[0]?.people.map(({ name }) => name)).toEqual(["Anna + Cora", "Beat"]);
  expect(combine(all, flows, ["beat"], "anna")).toEqual({ people: all, flows, viewer: "anna" });
  expect(combine(all, flows, ["anna", "beat", "cora"], "anna").flows).toEqual([]);
});

describe("a payment for several owners", () => {
  const anna = { id: "anna", name: "Anna" };
  const third = (id: string | null, isFamily = true) => ({
    numerator: 1,
    denominator: 3,
    owner: { id, name: id && (id in people ? people[id as Id] : "Erika"), isFamily },
  });

  it("was paid for the others in the family, or is owed to them", () => {
    const shares = [third("anna"), third("beat"), third("erika", false)];
    expect(forOthers([{ amount: "-90.00", shares }], anna)).toEqual([
      { kind: "paid", from: anna, to: { id: "beat", name: "Beat" }, sum: "30.00" },
    ]);
    expect(forOthers([{ amount: "90.00", shares }], anna)).toEqual([
      { kind: "received", from: { id: "beat", name: "Beat" }, to: anna, sum: "30.00" },
    ]);
  });

  it("is one amount for each, also of several properties, and all theirs if the payer owns nothing", () => {
    const all = { numerator: 1, denominator: 1, owner: { id: "cora", name: "Cora", isFamily: true } };
    const parts = [
      { amount: "-60.00", shares: [third("anna"), third("beat"), third("cora")] },
      { amount: "-5.00", shares: [all] },
    ];
    expect(forOthers(parts, anna).map(({ to, sum }) => [to.id, sum])).toEqual([
      ["beat", "20.00"],
      ["cora", "25.00"],
    ]);
  });

  it("leaves out whose share is open, and the payer's own", () => {
    expect(forOthers([{ amount: "-90.00", shares: [third("anna"), third(null)] }], anna)).toEqual([]);
  });
});
