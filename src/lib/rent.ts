/** What is left of a property's rent over twelve months. */
import type { AccountType } from "./accounts";
import type { Category } from "./categories";
import { fromCents, toCents } from "./import/amounts";
import { isWorkingDay, type Absence, type Days } from "./import/missing";
import { addDays } from "./import/periods";
import type { OwnedShare } from "./properties";

interface NamedAccount {
  id: string;
  bank: string;
  type: AccountType;
  lastDigits: string;
  currency: string;
  name: string | null;
}

/** What is left of a property's rent over some days, in its currency, and what Pica doesn't know about it. */
export interface RentLeft {
  year: Days;
  /** Null if a rate is missing. Costs and interest are negative; without a mortgage, there is none. */
  figures: { rent: string; costs: string; interest: string | null; left: string } | null;
  /** Newest first. */
  payments: {
    id: string;
    day: string;
    /** What of it belongs to the property. */
    amount: string;
    whole: string;
    text: string;
    category: Category | null;
    part: RentPart;
    currency: string;
    accountId: string;
    statementId: string;
  }[];
  /** All that counts, each in the property's currency, or null without a rate, and whose it was that day. */
  entries: {
    what: "rent" | "cost" | "interest";
    category: Category | null;
    amount: string | null;
    shares: OwnedShare[];
  }[];
  accountsWithout: { account: NamedAccount; without: Days[] }[];
  /** With the days of which somebody said that there is no statement. Nothing is known of them either. */
  accountsNoted: { account: NamedAccount; without: Days[] }[];
  mortgagesWithout: { account: NamedAccount; without: Days[] }[];
  /** Their interest can't be divided, as this property has no value. */
  mortgagesUnknown: NamedAccount[];
}

/** What a payment of a property counts as. `unclear`: money that came in and could be rent, a refund or a deposit. */
export type RentPart = "rent" | "cost" | "unclear";

/**
 * Neither rent nor cost: what only moves money, buys the home, or pays for a loan, as that often includes a repayment.
 * Its interest comes from its statements.
 */
const LEFT_OUT: readonly (Category | null)[] = [
  "loan_interest",
  "loan_payment",
  "property_purchase",
  "rent_deposit",
  "investments",
  "pension_saving",
  "card_settlement",
  "own_transfer",
  "family_transfer",
];

/** Money in that somebody has to look at, as it could be rent. */
const OTHER_INCOME: readonly (Category | null)[] = [null, "income", "pension_income", "investment_income"];

/** Properties that one payment can be for. */
export const MAX_PARTS = 20;

/** What somebody can pay or get for a property. Anything else has to get another category first. */
const OF_PROPERTIES: readonly (Category | null)[] = [
  null,
  "rental_income",
  "property_upkeep",
  // No cost there, but between the owners (`src/server/paid-for-others.ts`).
  "loan_interest",
  "utilities",
  "phone_internet",
  "insurance",
  "taxes",
  "authorities",
  "bank_fees",
  "shopping",
];
export const canBeOfProperty = (category: Category | null) => OF_PROPERTIES.includes(category);

/** Null if it doesn't count. A refund lowers the costs, and rent paid back lowers the rent. */
export function rentPartOf({ amount, category }: { amount: string; category: Category | null }): RentPart | null {
  if (LEFT_OUT.includes(category)) {
    return null;
  }
  if (category === "rental_income") {
    return "rent";
  }
  const isIn = toCents(amount) > BigInt(0);
  return isIn && OTHER_INCOME.includes(category) ? "unclear" : "cost";
}

/** The twelve calendar months that end on a day, or with the month before it if that one isn't over. */
export function yearUpTo(day: string): Days {
  const next = addDays(day, 1);
  const end = next.endsWith("-01") ? next : `${day.slice(0, 7)}-01`;
  return { firstDay: `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`, lastDay: addDays(end, -1) };
}

const daysOf = ({ firstDay, lastDay }: Days): string[] => {
  const all = [];
  for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) {
    all.push(day);
  }
  return all;
};

/** Days that follow each other as one range. */
function rangesOf(days: string[]): Days[] {
  const ranges: Days[] = [];
  for (const day of days) {
    const last = ranges.at(-1);
    if (last && addDays(last.lastDay, 1) === day) {
      last.lastDay = day;
    } else {
      ranges.push({ firstDay: day, lastDay: day });
    }
  }
  return ranges;
}

/** The days without a statement, so that payments may be missing. Not those of which somebody said that there is none. */
export function daysWithout(statements: Days[], absences: Absence[], year: Days): Days[] {
  const covered = [
    ...statements,
    // "No more will come" holds until one does.
    ...absences.filter(
      ({ firstDay, lastDay }) => lastDay !== null || !statements.some((each) => each.firstDay > firstDay),
    ),
  ];
  const open = daysOf(year).filter(
    (day) => !covered.some(({ firstDay, lastDay }) => firstDay <= day && (lastDay === null || day <= lastDay)),
  );
  return rangesOf(open).filter((range) => daysOf(range).some(isWorkingDay));
}

/** The days without a statement of which somebody said that there is none. Not those after the last one of all. */
export function daysNoted(statements: Days[], absences: Absence[], year: Days): Days[] {
  const noted = absences.flatMap(({ firstDay, lastDay }) => (lastDay === null ? [] : [{ firstDay, lastDay }]));
  const isIn = (day: string, all: Days[]) => all.some(({ firstDay, lastDay }) => firstDay <= day && day <= lastDay);
  const days = daysOf(year).filter((day) => isIn(day, noted) && !isIn(day, statements));
  return rangesOf(days).filter((range) => daysOf(range).some(isWorkingDay));
}

/** Interest that a loan's document asks for, for some days. */
export interface Interest extends Days {
  amount: string;
}

/**
 * A loan's interest for these days, as one amount per document, and the days no document covers. Of one that also covers
 * other days, it takes the part by days. Where several cover a day, as a notice and the yearly statement, only the
 * shortest counts.
 */
export function interestIn(documents: Interest[], year: Days): { parts: Sum[]; without: Days[] } {
  const inOrder = documents
    .map((document) => ({ ...document, length: daysOf(document).length }))
    .sort((a, b) => a.length - b.length);
  const byDocument = Map.groupBy(daysOf(year), (day) =>
    inOrder.find(({ firstDay, lastDay }) => firstDay <= day && day <= lastDay),
  );
  return {
    parts: [...byDocument].flatMap(([document, days]) =>
      document
        ? [
            {
              day: days.at(-1) ?? document.lastDay,
              amount: fromCents(
                (toCents(document.amount) * BigInt(2 * days.length) + BigInt(document.length)) /
                  BigInt(2 * document.length),
              ),
            },
          ]
        : [],
    ),
    without: rangesOf(byDocument.get(undefined) ?? []),
  };
}
type Sum = { day: string; amount: string };
