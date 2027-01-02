/** Retirement forecasts: what people typed in, and what Pica knows from accounts. Everybody in the family sees and changes them. */
import "server-only";
import { eq } from "drizzle-orm";
import { convert, type Rates, type TotalCurrency } from "@/lib/currency";
import {
  AHV_AGE,
  ahvPerMonth,
  averageMonth,
  expectedAt,
  germanPensionAge,
  hasBoth,
  PILLAR_3A_AGE,
  returnClassOf,
  USUAL_ASSUMPTIONS,
  usualMonth,
  type Assumptions,
  type Income,
  type Outlook,
  type Payout,
  type Pot,
  type PersonForecast,
  type Situation,
  type StoredPlan,
} from "@/lib/forecast";
import { split } from "@/lib/properties";
import { toCents, type Cents } from "@/lib/import/amounts";
import { byClassOf } from "@/lib/spread";
import { propertiesFor, wealthFor } from "@/server/accounts";
import { asUser } from "@/server/db/client";
import { forecastAssumptions, retirementPlans, users } from "@/server/db/schema";
import { allExpectedPensions } from "@/server/figures";
import { sumsOf } from "@/server/payments";
import { rentOf } from "@/server/property-payments";

const allPlans = (userId: string) =>
  asUser(userId, async (db) => {
    const rows = await db.select().from(retirementPlans);
    return new Map(rows.map(({ userId: id, ...plan }): [string, StoredPlan] => [id, plan]));
  });

/** Returns whether there is such a person. Replaces what was there. */
export const savePlan = (userId: string, personId: string, plan: StoredPlan) =>
  asUser(userId, async (db) => {
    if (!(await db.$count(users, eq(users.id, personId)))) {
      return false;
    }
    await db
      .insert(retirementPlans)
      .values({ userId: personId, ...plan })
      .onConflictDoUpdate({ target: retirementPlans.userId, set: plan });
    return true;
  });

/** Returns whether there was one. */
export const removePlan = (userId: string, personId: string) =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(retirementPlans)
      .where(eq(retirementPlans.userId, personId))
      .returning({ userId: retirementPlans.userId });
    return removed.length > 0;
  });

export const assumptionsFor = (userId: string): Promise<Assumptions> =>
  asUser(userId, async (db) => {
    const [row] = await db
      .select({
        inflation: forecastAssumptions.inflation,
        health: forecastAssumptions.health,
        cash: forecastAssumptions.cash,
        bonds: forecastAssumptions.bonds,
        shares: forecastAssumptions.shares,
        other: forecastAssumptions.other,
        payoutTax: forecastAssumptions.payoutTax,
      })
      .from(forecastAssumptions);
    return row ?? USUAL_ASSUMPTIONS;
  });

export const saveAssumptions = (userId: string, assumptions: Assumptions) =>
  asUser(userId, (db) =>
    db
      .insert(forecastAssumptions)
      .values(assumptions)
      .onConflictDoUpdate({ target: forecastAssumptions.id, set: assumptions }),
  );

type Wealth = Awaited<ReturnType<typeof wealthFor>>;
/** Money for retirement, which has its own rules. */
const RETIREMENT_TYPES: readonly string[] = ["pension", "pension_fund", "life_insurance"];

/** Those that can pay for life. */
const LIFELONG_TYPES: readonly string[] = ["pension_fund", "life_insurance"];

/** What somebody has and will get, in one currency, once for each outlook. Null if a rate is missing. */
function situationsOf(
  plan: StoredPlan,
  own: Wealth,
  expected: Awaited<ReturnType<typeof allExpectedPensions>>,
  currency: TotalCurrency,
  rates: Rates | null,
  year: number,
): Record<Outlook, Situation> | null {
  const withoutRate = new Set<string>();
  const inCents = (from: string, sum: string) => {
    const converted = convert({ currency: from, sum }, currency, rates);
    if (converted === null) {
      withoutRate.add(from);
    }
    return converted ?? BigInt(0);
  };
  const age = year - plan.birthYear;
  const { retirementAge } = plan;
  const fixed: Income[] = [
    ...(plan.ahv === null
      ? []
      : [
          {
            ...{ source: "ahv" as const, id: "ahv", isFixed: false },
            ...{ fromAge: plan.ahvAge ?? AHV_AGE, perMonth: ahvPerMonth(inCents("CHF", plan.ahv)) },
          },
        ]),
    ...(plan.germanPension === null
      ? []
      : [
          {
            ...{ source: "german" as const, id: "german", isFixed: false },
            ...{
              fromAge: plan.germanPensionAge ?? germanPensionAge(plan.birthYear),
              perMonth: inCents("EUR", plan.germanPension),
            },
          },
        ]),
    ...(plan.paidPension === null
      ? []
      : [
          {
            ...{ source: "paid" as const, id: "paid", isFixed: true },
            ...{ fromAge: retirementAge, perMonth: inCents(plan.currency, plan.paidPension) },
          },
        ]),
    ...(toCents(plan.otherIncome) === BigInt(0)
      ? []
      : [
          {
            ...{ source: "other" as const, id: "other", isFixed: false },
            ...{ fromAge: retirementAge, perMonth: inCents(plan.currency, plan.otherIncome) },
          },
        ]),
  ];
  const situationFor = (outlook: Outlook): Situation => {
    const pots: Pot[] = [];
    const incomes = [...fixed];
    const payouts: Payout[] = [];
    for (const each of own) {
      const { id, type, balance, held, currency: from } = each;
      // A home is either lived in or brings rent, which somebody types in; its mortgage goes with it.
      if (balance === null || each.type === "property" || type === "mortgage") {
        continue;
      }
      const isForRetirement = RETIREMENT_TYPES.includes(type);
      const found = isForRetirement
        ? expectedAt(expected.get(id) ?? [], retirementAge, outlook, each.takesCapital)
        : null;
      if (found?.kind === "pension") {
        const { amount, fromAge } = found;
        incomes.push({ source: "account", id, isFixed: true, fromAge, perMonth: inCents(from, amount) });
      } else if (found && type !== "pension") {
        // A Säule 3a grows here like everything else: its provider assumes something of its own.
        payouts.push({ id, fromAge: found.fromAge, amount: inCents(from, found.amount) });
      } else {
        const fromAge = isForRetirement ? PILLAR_3A_AGE : 0;
        for (const part of byClassOf({ type, held, value: inCents(from, balance) })) {
          pots.push({ class: returnClassOf(part.class), amount: part.value, fromAge, isTaxed: isForRetirement });
        }
      }
    }
    const saving = inCents(plan.currency, plan.saving);
    const premium = plan.healthPremium === null ? BigInt(0) : inCents(plan.currency, plan.healthPremium);
    return { age, retirementAge, lastAge: Math.max(plan.lastAge, age), saving, premium, pots, incomes, payouts };
  };
  const [low, medium, high] = [situationFor("low"), situationFor("medium"), situationFor("high")];
  return withoutRate.size === 0 ? { low, medium, high } : null;
}

/** What is left of the rents over a year, by the owner's ID, and who owns something that is rented out. */
async function rentsOf(userId: string, currency: TotalCurrency, rates: Rates | null) {
  const all = await propertiesFor(userId);
  const found = new Map<string, Cents | null>();
  for (const property of all) {
    const figures = (await rentOf(userId, property, all))?.figures;
    // A home somebody lives in has only costs, which are in the spending.
    if (!figures || toCents(figures.rent) <= BigInt(0)) {
      continue;
    }
    for (const { owner, amount } of split(figures.left, property.ownership)) {
      const own = convert({ currency: property.currency, sum: amount }, currency, rates);
      const before = owner.id === null ? null : found.get(owner.id);
      if (owner.id !== null) {
        found.set(owner.id, own === null || before === null ? null : own + (before ?? BigInt(0)));
      }
    }
  }
  return found;
}

/** Each person with their plan, what it leads to, and what Pica suggests for one. In the order of `people`. */
export async function retirementOf(
  userId: string,
  people: { id: string; name: string }[],
  currency: TotalCurrency,
  rates: Rates | null,
  year: number,
): Promise<PersonForecast[]> {
  const plans = await allPlans(userId);
  const wealth = await wealthFor(userId);
  const expected = await allExpectedPensions(userId);
  const sums = await sumsOf(userId, {});
  const rents = await rentsOf(userId, currency, rates);
  return people.map(({ id, name }) => {
    const rent = rents.get(id) ?? null;
    const own = wealth.filter(({ holder }) => holder?.id === id);
    const accounts = own
      .filter((asset): asset is Exclude<Wealth[number], { type: "property" }> => asset.type !== "property")
      .map((account) => ({
        ...account,
        // A Säule 3a is always paid as a capital.
        hasChoice: LIFELONG_TYPES.includes(account.type) && hasBoth(expected.get(account.id) ?? []),
      }));
    const plan = plans.get(id) ?? null;
    const situations = plan && situationsOf(plan, own, expected, currency, rates, year);
    return {
      id,
      name,
      plan,
      /** Null without a plan, or if a rate is missing. */
      situations,
      spending: plan && convert({ currency: plan.currency, sum: plan.spending }, currency, rates),
      rent: rent === null ? null : averageMonth(rent, 12),
      suggestion: usualMonth(
        sums.monthly ?? [],
        sums.months,
        id,
        accounts.map((account) => account.id),
      ),
      accounts,
    };
  });
}
