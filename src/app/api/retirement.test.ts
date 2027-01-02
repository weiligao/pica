import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { addSampleFigures } from "../../../scripts/sample-figures";
import { PATCH as changeAccount } from "@/app/api/accounts/[id]/route";
import { POST as assume } from "@/app/api/retirement/route";
import { DELETE as remove, POST as save } from "@/app/api/retirement/[id]/route";
import { USUAL_ASSUMPTIONS } from "@/lib/forecast";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { propertiesFor } from "@/server/accounts";
import { rentOf } from "@/server/property-payments";
import { assumptionsFor, retirementOf } from "@/server/retirement";

// The routes with a real database, and what the forecast is made of. Who is signed in is faked.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  await addSampleFigures(local.db, await addSampleFamily(local.db));
});

type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
async function call(route: Route, id: string, body: unknown, as: string | null = "beat") {
  vi.mocked(sessionUser).mockResolvedValue(as === null ? null : { id: as, name: as, isOwner: as === "anna" });
  const request = new Request("https://pica.example/api/x", {
    method: "POST",
    headers: { origin: "https://pica.example" },
    body: JSON.stringify(body),
  });
  return (await route(request, { params: Promise.resolve({ id }) })).status;
}
const PLAN = {
  ...{ birthYear: 1980, retirementAge: 65, lastAge: 90, currency: "CHF" },
  ...{
    spending: "4000.00",
    saving: "0.00",
    otherIncome: "300.00",
    ahv: null,
    germanPension: "500.00",
    paidPension: null,
    healthPremium: "400.00",
    ahvAge: null,
    germanPensionAge: null,
  },
};
const PEOPLE = ["anna", "beat", "cora"].map((id) => ({ id, name: id }));
const RATES = { day: "2026-12-31", perEuro: { CHF: "0.950000" } };
async function forecastOf(id: string, rates: typeof RATES | null = RATES) {
  const all = await retirementOf("beat", PEOPLE, "CHF", rates, 2027);
  return all.find((person) => person.id === id);
}

describe("a plan", () => {
  it("is saved, replaced and deleted by everybody in the family", async () => {
    expect((await forecastOf("cora"))?.plan).toBeNull();
    expect(await call(save, "cora", PLAN)).toBe(200);
    expect(await call(save, "cora", { ...PLAN, spending: "4500.00", germanPension: null }, "anna")).toBe(200);
    expect((await forecastOf("cora"))?.plan).toEqual({ ...PLAN, spending: "4500.00", germanPension: null });
    expect(await call(remove, "cora", null)).toBe(200);
    expect(await call(remove, "cora", null)).toBe(404);
    expect((await forecastOf("cora"))?.plan).toBeNull();
  });

  it("is refused if it is wrong, for nobody Pica knows, or from somebody who isn't signed in", async () => {
    for (const wrong of [
      { birthYear: 2050 },
      { retirementAge: 49 },
      { lastAge: 64 },
      { lastAge: 111 },
      { currency: "USD" },
      { spending: "-1.00" },
      { spending: "1000000.01" },
      { spending: null },
      { ahv: "2000" },
      { ahvAge: 59 },
      { germanPensionAge: 76 },
      { healthPremium: "4000.01" },
      { other: "1.00" },
    ]) {
      expect(await call(save, "cora", { ...PLAN, ...wrong }), JSON.stringify(wrong)).toBe(400);
    }
    expect(await call(save, "dora", PLAN)).toBe(404);
    expect(await call(save, "cora", PLAN, null)).toBe(401);
    expect(await call(remove, "anna", null, null)).toBe(401);
    expect((await forecastOf("cora"))?.plan).toBeNull();
  });
});

it("assumptions are the usual ones until somebody changes them", async () => {
  expect(await assumptionsFor("beat")).toEqual(USUAL_ASSUMPTIONS);
  const wanted = { ...USUAL_ASSUMPTIONS, shares: "4.00", inflation: "0.00" };
  expect(await call(assume, "", wanted)).toBe(200);
  expect(await call(assume, "", { ...wanted, shares: "4.50" }, "anna")).toBe(200);
  expect(await assumptionsFor("anna")).toEqual({ ...wanted, shares: "4.50" });
  expect(await call(assume, "", { ...wanted, payoutTax: "50.01" })).toBe(400);
  for (const shares of ["15.01", "-1.00", "4", null]) {
    expect(await call(assume, "", { ...wanted, shares })).toBe(400);
  }
  expect(await call(assume, "", USUAL_ASSUMPTIONS, null)).toBe(401);
  expect(await assumptionsFor("anna")).toEqual({ ...wanted, shares: "4.50" });
});

describe("what a forecast is made of", () => {
  it("has a pension fund's pension instead of its value, and the state pensions", async () => {
    const anna = await forecastOf("anna");
    const { incomes = [], pots = [], payouts } = anna?.situations?.medium ?? {};
    const fund = anna?.accounts.find(({ type }) => type === "pension_fund");
    expect(incomes).toEqual([
      expect.objectContaining({ id: "ahv", fromAge: 65, perMonth: BigInt(238_333) }),
      expect.objectContaining({ id: "german", fromAge: 67, perMonth: BigInt(14_250) }),
      expect.objectContaining({ id: fund?.id, fromAge: 65, perMonth: BigInt(210_000), isFixed: true }),
    ]);
    expect(payouts).toEqual([]);
    // Neither the fund, nor the home and its mortgages.
    const counted = (anna?.accounts ?? []).filter(({ type }) => !["pension_fund", "mortgage"].includes(type));
    const sum = counted.reduce(
      (all, { balance, currency }) => all + Number(balance) * (currency === "EUR" ? 0.95 : 1),
      0,
    );
    expect(Number(pots.reduce((all, { amount }) => all + amount, BigInt(0))) / 100).toBeCloseTo(sum);
  });

  it("has a pension fund's capital instead of its pension if somebody chooses so", async () => {
    const fund = (await forecastOf("anna"))?.accounts.find(({ type }) => type === "pension_fund");
    expect(fund).toMatchObject({ takesCapital: false, hasChoice: true });
    expect(await call(changeAccount, fund?.id ?? "", { takesCapital: true })).toBe(200);
    const anna = await forecastOf("anna");
    expect(anna?.accounts.find(({ id }) => id === fund?.id)?.takesCapital).toBe(true);
    expect(anna?.situations?.medium.payouts).toEqual([{ id: fund?.id, fromAge: 65, amount: BigInt(46_500_000) }]);
    expect(anna?.situations?.medium.incomes.map(({ id }) => id)).toEqual(["ahv", "german"]);
    // Everything else has nothing to choose.
    expect(anna?.accounts.filter(({ hasChoice }) => hasChoice)).toHaveLength(1);
  });

  it("has a pension that is already paid, which doesn't rise with prices", async () => {
    await call(save, "cora", { ...PLAN, birthYear: 1950, paidPension: "1500.00" });
    const incomes = (await forecastOf("cora"))?.situations?.medium.incomes;
    expect(incomes).toContainEqual({
      source: "paid",
      id: "paid",
      fromAge: 65,
      perMonth: BigInt(150_000),
      isFixed: true,
    });
  });

  it("has state pensions from the age that is typed in", async () => {
    await call(save, "cora", { ...PLAN, ahv: "1800.00", ahvAge: 63, germanPensionAge: 64 });
    const situation = (await forecastOf("cora"))?.situations?.medium;
    expect(situation?.incomes.slice(0, 2).map(({ fromAge }) => fromAge)).toEqual([63, 64]);
    expect(situation?.premium).toBe(BigInt(40_000));
  });

  it("has an insurance's capital by outlook, and a Säule 3a by what it is invested in, from 60 on", async () => {
    await call(save, "beat", { ...PLAN, germanPension: null });
    const { situations, accounts } = (await forecastOf("beat")) ?? {};
    const insurance = accounts?.find(({ type }) => type === "life_insurance")?.id;
    const payout = (amount: number) => [{ id: insurance, fromAge: 65, amount: BigInt(amount) }];
    expect(situations?.low.payouts).toEqual(payout(4_100_000));
    expect(situations?.medium.payouts).toEqual(payout(4_650_000));
    expect(situations?.high.payouts).toEqual(payout(5_600_000));
    const locked = situations?.medium.pots.filter(({ fromAge }) => fromAge === 60) ?? [];
    expect(new Set(locked.map((pot) => pot.class))).toEqual(new Set(["cash", "shares", "other"]));
  });

  it("suggests each owner's part of what is left of a rent, and nothing for who owns nothing rented out", async () => {
    const all = await propertiesFor("beat");
    const left = new Map<string, number>();
    for (const property of all) {
      const figures = (await rentOf("beat", property, all))?.figures;
      if (figures && Number(figures.rent) > 0) {
        for (const { owner, numerator, denominator } of property.ownership) {
          const own = (Number(figures.left) * numerator) / denominator / 12;
          left.set(owner.id ?? "", (left.get(owner.id ?? "") ?? 0) + own);
        }
      }
    }
    expect(left.size).toBeGreaterThan(0);
    for (const { id } of PEOPLE) {
      const own = left.get(id);
      const expected = own === undefined ? null : `${Math.floor(Math.max(0, own) / 10) * 10}.00`;
      expect((await forecastOf(id))?.rent, id).toBe(expected);
    }
  });

  it("calculates nothing if a rate is missing", async () => {
    const anna = await forecastOf("anna", null);
    expect(anna?.plan).not.toBeNull();
    expect(anna?.situations).toBeNull();
  });
});
