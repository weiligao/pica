/** Who files a tax return where, and whose figures belong in it. Pica only collects them and calculates no tax. */
import type { AccountType } from "./accounts";
import { CATEGORIES, type Category } from "./categories";
import { fromCents, toCents } from "./import/amounts";
import type { Days } from "./import/missing";
import { addDays } from "./import/periods";
import { split, type OwnedShare, type PropertyCountry, type YearFigures } from "./properties";
import type { RentLeft } from "./rent";
import type { TradeKind } from "./trades";

/** Those whose returns Pica collects figures for. */
const TAX_COUNTRIES = ["CH", "DE"] as const;
export type TaxCountry = (typeof TAX_COUNTRIES)[number];

export const CANTONS = [
  ...["AG", "AI", "AR", "BE", "BL", "BS", "FR", "GE", "GL", "GR", "JU", "LU", "NE"],
  ...["NW", "OW", "SG", "SH", "SO", "SZ", "TG", "TI", "UR", "VD", "VS", "ZG", "ZH"],
] as const;
export type Canton = (typeof CANTONS)[number];

/** Where somebody lives for taxes from a day on, as they typed it in. Pica doesn't judge it. */
export interface Residency {
  id: string;
  firstDay: string;
  country: PropertyCountry;
  /** Only in Switzerland, as each has forms of its own. */
  canton: Canton | null;
  /** Whether they have a home in another country too: then the treaty's rules decide, and an expert should look at it. */
  hasOtherHome: boolean;
}

export const taxYear = (year: number): Days => ({ firstDay: `${year}-01-01`, lastDay: `${year}-12-31` });

/** The years to show: the last one that is over, and the one before. */
export const taxYears = (today: string): number[] => {
  const last = Number(today.slice(0, 4)) - 1;
  return [last, last - 1];
};

/** What counted on some day of a year, the oldest first, with its days in that year. Each counts until the next. */
function during<Row extends { firstDay: string }>(rows: Row[], year: Days): (Row & { days: Days })[] {
  const inOrder = rows.toSorted((a, b) => a.firstDay.localeCompare(b.firstDay));
  return inOrder.flatMap((row, i) => {
    const next = inOrder[i + 1];
    const end = next ? addDays(next.firstDay, -1) : year.lastDay;
    const days = {
      firstDay: row.firstDay > year.firstDay ? row.firstDay : year.firstDay,
      lastDay: end < year.lastDay ? end : year.lastDay,
    };
    return days.firstDay <= days.lastDay ? [{ ...row, days }] : [];
  });
}

/** Where somebody lived in a year, and the days nobody has said anything about, or null. */
export function residencyIn(rows: Residency[], year: Days) {
  const stays = during(rows, year);
  const known = stays[0]?.days.firstDay;
  const unknown =
    known === year.firstDay ? null : { firstDay: year.firstDay, lastDay: known ? addDays(known, -1) : year.lastDay };
  return { stays, unknown };
}

/** The share somebody had in a year, the last one if it changed, or null. */
export function shareIn(shares: { firstDay: string; shares: OwnedShare[] }[], personId: string, year: Days) {
  return (
    during(shares, year)
      .flatMap((each) => each.shares.filter(({ owner }) => owner.id === personId))
      .at(-1) ?? null
  );
}

/** What somebody typed in for a property and a year, as far as a Swiss return asks for it. */
export type TypedFigures = Pick<YearFigures, "taxValue" | "rentalValue" | "fundBalance">;

/**
 * Somebody's part of it. What counts on the last day of the year goes by the shares of that day, the rental value by the
 * last ones they were part of.
 */
export function partOfTyped(
  typed: TypedFigures,
  shares: { firstDay: string; shares: OwnedShare[] }[],
  personId: string,
  year: Days,
): TypedFigures {
  const all = during(shares, year).map((each) => each.shares);
  const isIn = (each: OwnedShare[]) => each.some(({ owner }) => owner.id === personId);
  const part = (amount: string | null, its: OwnedShare[] | undefined) =>
    (amount && its && split(amount, its).find(({ owner }) => owner.id === personId)?.amount) ?? null;
  return {
    taxValue: part(typed.taxValue, all.at(-1)),
    fundBalance: part(typed.fundBalance, all.at(-1)),
    rentalValue: part(typed.rentalValue, all.findLast(isIn)),
  };
}

/** One return somebody has to think about, and why. */
export interface TaxReturn {
  country: TaxCountry;
  /** When they lived there. Empty if it is only for a property. */
  stays: ReturnType<typeof residencyIn>["stays"];
  /**
   * Whether all figures belong in it, and not only those of the country's own properties: for who lived there, and in
   * Switzerland for everybody, as all income and wealth set the rate.
   */
  isWhole: boolean;
}

/**
 * The returns of a year: one for each country somebody lived in, and for each where they own property. None while nobody
 * has said where they lived, as that decides what belongs in them.
 */
export function returnsIn(stays: TaxReturn["stays"], owned: { country: PropertyCountry }[]): TaxReturn[] {
  if (stays.length === 0) {
    return [];
  }
  return TAX_COUNTRIES.flatMap((country) => {
    const own = stays.filter((stay) => stay.country === country);
    const isNeeded = own.length > 0 || owned.some((property) => property.country === country);
    return isNeeded ? [{ country, stays: own, isWhole: own.length > 0 || country === "CH" }] : [];
  });
}

/** What a property's country means for a return, as a key of its text. Null for a property at home. */
export function treatmentOf(
  { country, stays }: TaxReturn,
  property: PropertyCountry,
): "only_rate" | "credited" | "other_country" | null {
  if (property === country || stays.length === 0) {
    return null;
  }
  if (property === "other") {
    return "other_country";
  }
  return country === "CH" ? "only_rate" : "credited";
}

/** Somebody's part of a property's rent, costs and interest, each by the shares of its day. Null if a rate is missing. */
export function partOfRent(entries: RentLeft["entries"], personId: string) {
  const sumOf = (own: RentLeft["entries"]) =>
    own.reduce<string | null>((sum, { amount, shares }) => {
      if (sum === null || amount === null) {
        return null;
      }
      const part = split(amount, shares).find(({ owner }) => owner.id === personId)?.amount ?? "0.00";
      return fromCents(toCents(sum) + toCents(part));
    }, "0.00");
  const all = Map.groupBy(entries, ({ what }) => what);
  const costs = all.get("cost") ?? [];
  return {
    ...{ rent: sumOf(all.get("rent") ?? []), costs: sumOf(costs), interest: sumOf(all.get("interest") ?? []) },
    /** In the order of the list of categories, as upkeep counts for taxes and other costs may not. */
    costsBy: [...CATEGORIES, null].flatMap((category) => {
      const its = costs.filter((cost) => cost.category === category);
      return its.length > 0 ? [{ category, amount: sumOf(its) }] : [];
    }),
  };
}

/** What came in and belongs in a return. Rent is with its property. */
export const EARNED = ["income", "pension_income", "investment_income"] as const satisfies readonly Category[];
/** Payments that often belong in a return. */
export const PAID = ["donations", "insurance", "medical"] as const satisfies readonly Category[];

/** All payments of a year with a category, in one currency. */
interface Total<Key extends Category> {
  category: Key;
  currency: string;
  sum: string;
}

/** What an account held on the day its figure is from. */
interface Security {
  id: string;
  name: string;
  isin: string | null;
  units: string | null;
  price: string | null;
  currency: string;
  isPriceInPercent: boolean;
  value: string;
}

/** One purchase, sale, payout or fee of a depot. */
export interface TradeOfYear {
  id: string;
  documentId: string;
  kind: TradeKind;
  day: string;
  name: string;
  isin: string | null;
  units: string | null;
  price: string | null;
  currency: string;
  isPriceInPercent: boolean;
  amount: string | null;
  amountCurrency: string;
  fees: string;
  swissTax: string;
  otherTax: string;
}

/**
 * Dividends and interest before taxes and fees, by currency. Those with the Swiss withholding tax come first and apart,
 * as in the Swiss list of securities.
 */
export function grossIncome(trades: TradeOfYear[]): { hasSwissTax: boolean; currency: string; sum: string }[] {
  const income = trades.filter(({ kind }) => kind === "income");
  return [true, false].flatMap((hasSwissTax) =>
    [
      ...Map.groupBy(
        income.filter(({ swissTax }) => toCents(swissTax) > BigInt(0) === hasSwissTax),
        ({ amountCurrency }) => amountCurrency,
      ),
    ].map(([currency, its]) => ({
      ...{ hasSwissTax, currency },
      sum: fromCents(
        its
          .flatMap(({ amount, fees, swissTax, otherTax }) => [amount ?? "0.00", fees, swissTax, otherTax])
          .reduce((sum, each) => sum + toCents(each), BigInt(0)),
      ),
    })),
  );
}

/** An account or debt on the last day of a year. */
export interface YearEnd {
  id: string;
  bank: string;
  type: AccountType;
  lastDigits: string;
  currency: string;
  name: string | null;
  /** Null without any statement up to then. */
  balance: string | null;
  /** The earlier day the balance is from, or null if it is from the last day itself. */
  knownOn: string | null;
}

/** What Pica has for somebody's returns of a year. */
export interface TaxFigures extends ReturnType<typeof residencyIn> {
  id: string;
  name: string;
  year: number;
  /** Filed ones, for everybody. */
  certificates: { id: string; name: string }[];
  /** Whether an account's holder is open, so that it could be missing. */
  hasOpenAccounts: boolean;
  /** Loans for properties without a value, so that nobody's part is known. */
  undivided: YearEnd[];
  returns: (TaxReturn & {
    /** Without retirement money and loans. Only for Switzerland, as it taxes wealth, like the loans. */
    accounts: (YearEnd & { securities: Security[] })[];
    /** What happened in each depot in the year, if anything did. Without retirement money. */
    depots: (YearEnd & { trades: TradeOfYear[]; gross: ReturnType<typeof grossIncome> })[];
    /** The person's part. `without`: days no document has the interest for. */
    loans: (YearEnd & { interest: string; without: Days[] })[];
    properties: {
      id: string;
      name: string;
      country: PropertyCountry;
      currency: string;
      treatment: ReturnType<typeof treatmentOf>;
      share: OwnedShare;
      rent: RentLeft;
      figures: ReturnType<typeof partOfRent>;
      /** The person's part. Null if nobody typed it in, and outside a Swiss return. */
      typed: TypedFigures;
      /** Of its mortgages. */
      banks: string[];
    }[];
    earned: Total<(typeof EARNED)[number]>[];
    paid: Total<(typeof PAID)[number]>[];
    /** Who should send certificates. */
    has: { banks: string[]; retirement: string[] };
  })[];
}
