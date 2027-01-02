/** What somebody could live on after retirement: a year-by-year calculation in today's money. */
import type { AccountType } from "./accounts";
import { CATEGORY_GROUPS } from "./categories";
import type { TotalCurrency } from "./currency";
import type { AssetClass } from "./spread";
import { fromCents, toCents, type Cents } from "./import/amounts";
import { perMonth, type PensionPer, type Scenario } from "./pensions";

/** What a yearly return is assumed for. Keys, never shown: the names are in `src/lib/i18n/`. */
export const RETURN_CLASSES = ["cash", "bonds", "shares", "other"] as const;
export type ReturnClass = (typeof RETURN_CLASSES)[number];

/** In the order shown. */
export const ASSUMPTIONS = ["inflation", "health", ...RETURN_CLASSES, "payoutTax"] as const;
/**
 * In percent a year, before inflation: returns, and how much health insurance premiums rise. `payoutTax` is what is taken
 * once of retirement money paid as a capital.
 */
export type Assumptions = Record<(typeof ASSUMPTIONS)[number], string>;

/**
 * Until somebody changes them. Inflation is in the Swiss National Bank's range for stable prices, 0 to 2%. Shares are
 * below what Swiss ones brought from 1926 to 2024 (7.7%), and bonds too (4.0%), for costs and as the past promises nothing.
 * The average Swiss premium rose from 128 francs a month in 1996 to 412 in 2027. The tax on a capital depends on the
 * canton and the amount, in Zurich about 5% for 100,000 francs and 11% for a million.
 */
export const USUAL_ASSUMPTIONS: Assumptions = {
  inflation: "1.00",
  health: "3.80",
  cash: "0.50",
  bonds: "1.50",
  shares: "5.00",
  other: "2.50",
  payoutTax: "8.00",
};
export const maxPercent = (key: keyof Assumptions) => (key === "payoutTax" ? 50 : 15);

/** How many percentage points the cautious and the optimistic calculation are away from the assumed return. */
export const RETURN_SPREAD: Record<ReturnClass, string> = {
  cash: "0.50",
  bonds: "1.00",
  shares: "2.00",
  other: "1.00",
};

export const OUTLOOKS = ["low", "medium", "high"] as const;
export type Outlook = (typeof OUTLOOKS)[number];

/** What a person typed in about their retirement. Amounts are a month, in today's money. */
export interface RetirementPlan {
  birthYear: number;
  retirementAge: number;
  /** The money has to last until the end of the year in which they get this old. */
  lastAge: number;
  spending: string;
  /** The part of it for health insurance, which rises faster than prices. Null if it is unknown, or none. */
  healthPremium: string | null;
  /** Put aside until retirement. */
  saving: string;
  /** From retirement on, such as rents. */
  otherIncome: string;
  /** From the AHV, in CHF; null while it is unknown. */
  ahv: string | null;
  /** From when on; null for the ordinary age. */
  ahvAge: number | null;
  /** The German "gesetzliche Rente", in EUR. */
  germanPension: string | null;
  germanPensionAge: number | null;
  /** From a pension fund or a former employer, already being paid. Null without one. */
  paidPension: string | null;
}

export const MIN_RETIREMENT_AGE = 50;
export const MAX_RETIREMENT_AGE = 75;
export const MAX_LAST_AGE = 110;
/** Earliest and latest start of a state pension. */
export const MIN_STATE_AGE = 60;
export const MAX_STATE_AGE = 75;

/** Whether the health insurance premium is a part of the spending. */
export const premiumFits = ({ spending, healthPremium }: Pick<RetirementPlan, "spending" | "healthPremium">) =>
  healthPremium === null || toCents(healthPremium) <= toCents(spending);

/** Whether somebody is retired this year. */
export const isRetired = (
  { birthYear, retirementAge }: Pick<RetirementPlan, "birthYear" | "retirementAge">,
  year: number,
) => year - birthYear >= retirementAge;

/** Whether the ages go together, for somebody alive in `year`. */
export const areAgesPossible = (
  { birthYear, retirementAge, lastAge }: Pick<RetirementPlan, "birthYear" | "retirementAge" | "lastAge">,
  year: number,
) => birthYear >= 1900 && birthYear <= year && lastAge >= retirementAge && lastAge >= year - birthYear;

/** The AHV's reference age. Women born up to 1963 reach theirs some months earlier. */
export const AHV_AGE = 65;
/** The AHV pays thirteen pensions a year since December 2026. */
const AHV_MONTHS = BigInt(13);
/** Five years before the AHV's reference age, a Säule 3a can be taken out. */
export const PILLAR_3A_AGE = 60;
/** The ordinary age for the German pension, in whole years: between two birthdays, the later one. */
export function germanPensionAge(birthYear: number): number {
  if (birthYear < 1947) {
    return 65;
  }
  return birthYear <= 1958 ? 66 : 67;
}

/** Money in one class that can be used from an age on. */
export interface Pot {
  class: ReturnClass;
  /** In the minus for a debt. */
  amount: Cents;
  fromAge: number;
  /** Whether `payoutTax` is taken off once it can be used. */
  isTaxed: boolean;
}

/** Paid every month from an age on. */
export interface Income {
  source: "ahv" | "german" | "paid" | "account" | "other";
  /** Of the account that pays it, or its source. */
  id: string;
  fromAge: number;
  perMonth: Cents;
  /** Stays the same in francs, so that it buys less every year. Otherwise it rises with prices. */
  isFixed: boolean;
}

/** Paid once, from retirement money. What it will be, before taxes and not in today's money. */
export interface Payout {
  id: string;
  fromAge: number;
  amount: Cents;
}

/** All that one calculation needs, in one currency. */
export interface Situation {
  /** How old the person gets this year. */
  age: number;
  retirementAge: number;
  lastAge: number;
  saving: Cents;
  /** Of the spending a month, what rises like health insurance premiums. */
  premium: Cents;
  pots: Pot[];
  incomes: Income[];
  payouts: Payout[];
}

const ZERO = BigInt(0);
const YEAR = BigInt(12);
/** Factors are whole numbers of millionths of millionths. */
const ONE = BigInt(10) ** BigInt(12);

/** How much a class grows in a year, less inflation. */
function growth(ofClass: ReturnClass, outlook: Outlook, assumptions: Assumptions): bigint {
  const spread = { low: -toCents(RETURN_SPREAD[ofClass]), medium: ZERO, high: toCents(RETURN_SPREAD[ofClass]) }[
    outlook
  ];
  // A percentage has two decimals too, so hundredths of a percent are its "cents".
  const all = BigInt(10_000);
  return ((all + toCents(assumptions[ofClass]) + spread) * ONE) / (all + toCents(assumptions.inflation));
}

/** What an amount named for a later year buys, in today's money. */
function today(amount: Cents, years: number, { inflation }: Assumptions): Cents {
  const all = BigInt(10_000);
  const times = BigInt(years);
  return (amount * all ** times) / (all + toCents(inflation)) ** times;
}

/** What is left of retirement money once it is paid as a capital. */
const afterTax = (amount: Cents, { payoutTax }: Assumptions): Cents => {
  const all = BigInt(10_000);
  return (amount * (all - toCents(payoutTax))) / all;
};

/** An income's first year, in today's money, for somebody of an age. */
export const atFirst = (
  { isFixed, perMonth: amount, fromAge }: Income,
  age: number,
  assumptions: Assumptions,
): Cents => (isFixed ? today(amount, Math.max(0, fromAge - age), assumptions) : amount);

type Money = Record<ReturnClass, Cents>;
const sumOf = (money: Money) => RETURN_CLASSES.reduce((sum, each) => sum + money[each], ZERO);
const only = (cash: Cents): Money => ({ cash, bonds: ZERO, shares: ZERO, other: ZERO });
const map = (money: Money, change: (amount: Cents, ofClass: ReturnClass) => Cents): Money => ({
  cash: change(money.cash, "cash"),
  bonds: change(money.bonds, "bonds"),
  shares: change(money.shares, "shares"),
  other: change(money.other, "other"),
});
/** Adds or takes away from every class alike, so that the mix stays. What is then missing is a debt in cash. */
function change(money: Money, by: Cents): Money {
  const all = sumOf(money);
  const next = all + by;
  if (all <= ZERO || next <= ZERO) {
    return only(next);
  }
  return map(money, (amount) => (amount * next) / all);
}

/** Pays debts with what there is. */
function settled(money: Money): Money {
  const owned = map(money, (amount) => (amount > ZERO ? amount : ZERO));
  return change(owned, sumOf(money) - sumOf(owned));
}

export interface Year {
  age: number;
  /** At the start of the year, in today's money, also what can't be used yet. */
  wealth: Cents;
}

/** Goes through the years. `missingFrom` is the age at which the money no longer covers the spending, or null. */
export function simulate(
  { age: now, retirementAge, lastAge, saving, premium, pots, incomes, payouts }: Situation,
  spending: Cents,
  outlook: Outlook,
  assumptions: Assumptions,
): { years: Year[]; missingFrom: number | null } {
  const factors = map(only(ZERO), (_, ofClass) => growth(ofClass, outlook, assumptions));
  // A debt doesn't shrink by itself.
  const grow = (money: Money) =>
    map(money, (amount, ofClass) => (amount > ZERO ? (amount * factors[ofClass]) / ONE : amount));
  const ofPremium =
    ((BigInt(10_000) + toCents(assumptions.health)) * ONE) / (BigInt(10_000) + toCents(assumptions.inflation));
  /** What the premium costs by now, in today's money. */
  let premiumNow = premium;
  let free = only(ZERO);
  let locked = pots;
  const years: Year[] = [];
  let missingFrom: number | null = null;
  for (let age = now; age <= lastAge; age++) {
    for (const pot of locked.filter(({ fromAge }) => fromAge <= age)) {
      const amount = pot.isTaxed ? afterTax(pot.amount, assumptions) : pot.amount;
      free = { ...free, [pot.class]: free[pot.class] + amount };
    }
    free = settled(free);
    locked = locked.filter(({ fromAge }) => fromAge > age);
    for (const payout of payouts) {
      if (Math.max(payout.fromAge, retirementAge, now) === age) {
        free = change(free, afterTax(today(payout.amount, age - now, assumptions), assumptions));
      }
    }
    years.push({ age, wealth: sumOf(free) + locked.reduce((sum, { amount }) => sum + amount, ZERO) });
    const income = incomes
      .filter(({ fromAge }) => fromAge <= age)
      .reduce(
        (sum, each) => sum + YEAR * (each.isFixed ? today(each.perMonth, age - now, assumptions) : each.perMonth),
        ZERO,
      );
    const left = income + YEAR * (age < retirementAge ? saving : premium - premiumNow - spending);
    // What is spent is gone at the start of the year, what is saved only there at its end.
    free = left < ZERO ? grow(change(free, left)) : change(grow(free), left);
    if (age >= retirementAge && sumOf(free) < ZERO) {
      missingFrom ??= age;
      free = only(ZERO);
    }
    locked = locked.map((pot) => ({ ...pot, amount: (pot.amount * factors[pot.class]) / ONE }));
    premiumNow = (premiumNow * ofPremium) / ONE;
  }
  return { years, missingFrom };
}

export type StoredPlan = RetirementPlan & { currency: TotalCurrency };

/** What the page shows for a person. Amounts are in the viewer's currency for totals, unless they are in the plan. */
export interface PersonForecast {
  id: string;
  name: string;
  plan: StoredPlan | null;
  /** Null without a plan, or if a rate is missing. */
  situations: Record<Outlook, Situation> | null;
  spending: Cents | null;
  suggestion: ReturnType<typeof usualMonth>;
  /** Their part of what is left of the rents a month. Null if nothing of theirs is rented out, or a rate is missing. */
  rent: string | null;
  accounts: {
    id: string;
    type: AccountType;
    name: string | null;
    lastDigits: string;
    currency: string;
    balance: string | null;
    /** Whether a person chose the capital instead of the pension. */
    takesCapital: boolean;
    /** Whether its document expects both, so that there is something to choose. */
    hasChoice: boolean;
  }[];
}

/** Results are no more exact than this: ten francs or euros. */
const STEP = BigInt(1000);

/** The largest multiple of `STEP` for which something holds that holds for all smaller ones, and not for all. */
function largest(holds: (amount: Cents) => boolean): Cents {
  let [low, high] = [ZERO, BigInt(1)];
  while (holds(high * STEP)) {
    [low, high] = [high, high * BigInt(2)];
  }
  while (high - low > BigInt(1)) {
    const middle = (low + high) / BigInt(2);
    [low, high] = holds(middle * STEP) ? [middle, high] : [low, middle];
  }
  return low * STEP;
}

/** What can be spent a month from retirement on, so that the money lasts. */
export const livable = (situation: Situation, outlook: Outlook, assumptions: Assumptions): Cents =>
  largest((spending) => simulate(situation, spending, outlook, assumptions).missingFrom === null);

/** What has to be saved a month on top, so that the spending is covered. Null if nobody can save anymore. */
export function extraSaving(situation: Situation, spending: Cents, assumptions: Assumptions): Cents | null {
  const isMissing = (extra: Cents) =>
    simulate({ ...situation, saving: situation.saving + extra }, spending, "medium", assumptions).missingFrom !== null;
  if (!isMissing(ZERO)) {
    return ZERO;
  }
  return situation.age >= situation.retirementAge ? null : largest(isMissing) + STEP;
}

/** What money is in, by what is assumed to come of it. */
export const returnClassOf = (ofClass: AssetClass): ReturnClass =>
  ofClass === "cash" || ofClass === "bonds" || ofClass === "shares" ? ofClass : "other";

/** Which of a document's forecasts stands for an outlook: the first there is. */
const FORECASTS: Record<Outlook, Scenario[]> = {
  low: ["low", "guaranteed", "expected", "medium", "high"],
  medium: ["expected", "medium", "low", "guaranteed", "high"],
  high: ["high", "expected", "medium", "low", "guaranteed"],
};

interface Forecast {
  ageMonths: number;
  scenario: Scenario;
  pension: string | null;
  per: PensionPer | null;
  capital: string | null;
}

const hasPension = ({ pension, per }: Forecast) => pension !== null && per !== null;
const hasCapital = ({ capital }: Forecast) => capital !== null;
/** Whether a document expects both a pension and a capital. */
export const hasBoth = (forecasts: Forecast[]) => forecasts.some(hasPension) && forecasts.some(hasCapital);

/**
 * What a document expects for somebody who retires at an age: of the ages it prints, the last one up to then, or the
 * first one after. A pension if it prints one, otherwise a capital; the other way round for who takes the capital. Null if
 * it expects nothing.
 */
export function expectedAt(
  forecasts: Forecast[],
  retirementAge: number,
  outlook: Outlook,
  takesCapital = false,
): { kind: "pension" | "capital"; amount: string; fromAge: number } | null {
  const pensions = forecasts.filter(hasPension);
  const capitals = forecasts.filter(hasCapital);
  const isCapital = pensions.length === 0 || (takesCapital && capitals.length > 0);
  const usable = isCapital ? capitals : pensions;
  const scenario = FORECASTS[outlook].find((each) => usable.some((forecast) => forecast.scenario === each));
  const inOrder = usable.filter((forecast) => forecast.scenario === scenario).sort((a, b) => a.ageMonths - b.ageMonths);
  const found = inOrder.findLast(({ ageMonths }) => ageMonths <= retirementAge * 12) ?? inOrder[0];
  if (!found) {
    return null;
  }
  const fromAge = Math.max(retirementAge, Math.ceil(found.ageMonths / 12));
  const { pension, per, capital } = found;
  if (!isCapital && pension !== null && per !== null) {
    return { kind: "pension", amount: perMonth(pension, per), fromAge };
  }
  return capital === null ? null : { kind: "capital", amount: capital, fromAge };
}

/** The AHV's pensions of a year, as one amount a month. */
export const ahvPerMonth = (pension: Cents): Cents => (pension * AHV_MONTHS) / YEAR;

/** How many months count for what somebody spends and saves. */
const MONTHS = 12;
/** What is put aside, only moved or owed back, and a home that is bought once. */
const NOT_SPENT: readonly string[] = [
  "investments",
  "pension_saving",
  "property_purchase",
  "rent_deposit",
  "own_transfer",
  "family_transfer",
];

/** What an amount is a month, rounded down to ten; nothing if it is in the minus. */
export const averageMonth = (all: Cents, months: number) =>
  fromCents(all > ZERO ? (all / (BigInt(months) * STEP)) * STEP : ZERO);

/**
 * What a person spent and saved a month on average, over the last twelve months in which nothing of theirs is missing.
 * Null without any.
 */
export function usualMonth(
  monthly: { month: string; category: string | null; holder: string; accountId: string; amount: string }[],
  months: { month: string; missing: string[] }[],
  holder: string,
  accountIds: string[],
): { spending: string; saving: string; months: number } | null {
  const own = monthly.filter((each) => each.holder === holder);
  const complete = months
    .filter(
      ({ month, missing }) =>
        own.some((each) => each.month === month) && !missing.some((id) => accountIds.includes(id)),
    )
    .map(({ month }) => month)
    .sort()
    .slice(-MONTHS);
  if (complete.length === 0) {
    return null;
  }
  const counted = own.filter(
    ({ month, category }) => complete.includes(month) && !(category !== null && NOT_SPENT.includes(category)),
  );
  const sum = (some: typeof counted) => some.reduce((all, { amount }) => all + toCents(amount), ZERO);
  const income: readonly string[] = CATEGORY_GROUPS.income;
  // Money back from a shop lowers the spending; money in without a category is taken for income.
  const isIncome = ({ category, amount }: (typeof counted)[number]) =>
    category === null ? !amount.startsWith("-") : income.includes(category);
  const spent = -sum(counted.filter((each) => !isIncome(each)));
  const left = sum(counted);
  const average = (all: Cents) => averageMonth(all, complete.length);
  return { spending: average(spent), saving: average(left), months: complete.length };
}
