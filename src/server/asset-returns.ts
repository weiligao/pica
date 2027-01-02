/** What each account and property earned in each year that is over. Everybody in the family sees all of it (`asUser`). */
import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import {
  courseOfCertificate,
  courseOfDeposit,
  courseOfProperty,
  courseOfSavings,
  earnedIn,
  type AssetInYear,
  type Course,
  type Earned,
} from "@/lib/asset-returns";
import { inCurrency } from "@/lib/flows";
import { fromCents, toCents } from "@/lib/import/amounts";
import { addDays, daysBetween } from "@/lib/import/periods";
import { latestUpTo, swissToday } from "@/lib/properties";
import { propertiesFor, type accountsFor } from "@/server/accounts";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { ratesForPayments } from "@/server/currencies";
import { asUser } from "@/server/db/client";
import {
  absences,
  payeeCategories,
  paymentCategories,
  payments,
  statements,
  terms,
  timeDepositTerms,
} from "@/server/db/schema";
import { rentsOf } from "@/server/property-payments";
import { depotYears } from "@/server/trades";

type Account = Awaited<ReturnType<typeof accountsFor>>[number];

/** Not everyday accounts and cards, where money only passes through, and not debts. */
const WITH_RETURN: readonly Account["type"][] = [
  "savings",
  "time_deposit",
  "securities",
  "pension",
  "pension_fund",
  "life_insurance",
];
/** From one yearly statement to the next can be a little more than a year. Over more than that, it isn't one year's return. */
const MAX_DAYS = 400;

/** In another currency, with the rate of each day. Null if one is missing. */
async function convertCourse(course: Course, from: string, to: string): Promise<Course | null> {
  const amounts = [
    { day: course.firstDay, cents: course.before },
    { day: course.lastDay, cents: course.after },
    ...course.flows,
  ].map(({ day, cents }) => ({ day, currency: from, sum: fromCents(cents) }));
  const [before, after, ...flows] = inCurrency(amounts, to, await ratesForPayments(amounts, to));
  const known = flows.flatMap(({ day, cents }) => (cents === null ? [] : [{ day, cents }]));
  return !before || !after || before.cents === null || after.cents === null || known.length < flows.length
    ? null
    : { ...course, before: before.cents, after: after.cents, flows: known };
}

const earnedFrom = async (course: Course | "missing", from: string, to: string): Promise<Earned | null> => {
  const converted = course === "missing" ? null : await convertCourse(course, from, to);
  return converted && earnedIn(converted);
};

/** The statements of these accounts that don't list what they held, the oldest first. */
const figuresOf = (userId: string, accountIds: string[]) =>
  asUser(userId, async (db) => {
    const found = await db
      .select({ statement: statements, terms })
      .from(statements)
      .leftJoin(terms, eq(terms.statementId, statements.id))
      .where(inArray(statements.accountId, accountIds))
      .orderBy(asc(statements.lastDay));
    const paid = await db
      .select({
        ...{ statementId: payments.statementId, day: payments.day, amount: payments.amount },
        category: categoryOfPayment,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .where(inArray(statements.accountId, accountIds));
    const byStatement = Map.groupBy(paid, ({ statementId }) => statementId);
    return {
      statements: found.map(({ statement, terms: own }) => ({
        ...statement,
        terms: own,
        payments: byStatement.get(statement.id) ?? [],
      })),
      absences: await db.select().from(absences).where(inArray(absences.accountId, accountIds)),
      deposits: await db.select().from(timeDepositTerms).where(inArray(timeDepositTerms.accountId, accountIds)),
    };
  });

/** Each account and each person's part of a property, in each year that is over, in one currency. */
export async function assetsInYears(userId: string, all: Account[], currency: string, today = swissToday()) {
  const found: (AssetInYear & { id: string; account: Account | null })[] = [];
  const thisYear = today.slice(0, 4);
  const withReturn = all.filter(({ type }) => WITH_RETURN.includes(type));
  const add = (account: Account, year: string, earned: Earned | null) =>
    found.push({
      ...{ id: account.id, account, kind: account.type, year, name: "" },
      ...{ holderId: account.holder?.id ?? null, earned },
    });

  const depots = await depotYears(userId, withReturn, currency);
  for (const { account, years } of depots) {
    for (const { year, from, to, result, capitalDays } of years.filter((each) => each.year < thisYear)) {
      const isOneYear = daysBetween(from, to) <= MAX_DAYS;
      add(
        account,
        year,
        result && isOneYear
          ? { firstDay: addDays(from, 1), lastDay: to, gain: toCents(result.gain), capitalDays }
          : null,
      );
    }
  }

  const isDepot = new Set(depots.map(({ account }) => account.id));
  const others = withReturn.filter(({ id }) => !isDepot.has(id));
  const figures = await figuresOf(
    userId,
    others.map(({ id }) => id),
  );
  const firstYear = Math.min(
    ...[...figures.statements.map(({ firstDay }) => firstDay.slice(0, 4)), ...found.map(({ year }) => year)].map(
      Number,
    ),
    Number(thisYear),
  );
  const years = Array.from({ length: Number(thisYear) - firstYear }, (_, i) => String(firstYear + i));
  for (const account of others) {
    const ofAccount = <Row extends { accountId: string }>(rows: Row[]) =>
      rows.filter(({ accountId }) => accountId === account.id);
    const own = ofAccount(figures.statements);
    const [typed] = ofAccount(figures.deposits);
    const deposits = own.map(({ lastDay: day, closing, terms: printed }) => ({
      ...{ day, balance: closing, rate: printed?.rate ?? typed?.rate ?? null },
      lastDay: printed?.fixedUntil ?? typed?.lastDay ?? null,
    }));
    const certificates = own.filter(({ kind }) => kind === "value");
    for (const year of years) {
      const course =
        account.type === "time_deposit"
          ? courseOfDeposit(deposits, year)
          : (courseOfSavings(
              own.filter(({ kind }) => kind === "movements"),
              ofAccount(figures.absences),
              year,
            ) ??
            courseOfCertificate(
              certificates.map(({ lastDay: day, closing, terms: printed }) => ({
                ...{ day, closing, paidIn: printed?.paidIn ?? null },
                ...{ allowances: printed?.allowances ?? null, interest: printed?.interest ?? null },
              })),
              year,
            ));
      if (course) {
        add(account, year, await earnedFrom(course, account.currency, currency));
      }
    }
  }

  const properties = await propertiesFor(userId, today);
  for (const property of properties) {
    const rentIn = await rentsOf(userId, property, properties);
    for (const year of years) {
      const days = { firstDay: `${year}-01-01`, lastDay: `${year}-12-31` };
      const owners = latestUpTo(property.shares, days.lastDay, ({ firstDay }) => firstDay)?.shares ?? [];
      const rent = await rentIn(days);
      const counted = rent?.payments ?? [];
      const isSure = (rent?.accountsWithout ?? []).length === 0 && counted.every(({ part }) => part !== "unclear");
      const course = courseOfProperty(property.values, year);
      // Somebody living there gets no rent, and a value nobody updates says nothing.
      const isKnown = course !== null && isSure && (counted.length > 0 || course.before !== course.after);
      const ofAll = isKnown ? await convertCourse(course, property.currency, currency) : null;
      const payments = counted.map(({ day, amount, currency: paidIn }) => ({ day, currency: paidIn, sum: amount }));
      const paid = inCurrency(payments, currency, await ratesForPayments(payments, currency));
      for (const { owner, numerator, denominator } of owners.filter((each) => each.owner.isFamily)) {
        const part = (cents: bigint) => (cents * BigInt(numerator)) / BigInt(denominator);
        found.push({
          ...{ id: property.id, account: null, kind: "property", year, name: property.name, holderId: owner.id },
          earned:
            ofAll && paid.every(({ cents }) => cents !== null)
              ? earnedIn({
                  ...{ firstDay: ofAll.firstDay, lastDay: ofAll.lastDay },
                  ...{ before: part(ofAll.before), after: part(ofAll.after) },
                  flows: paid
                    .filter(({ day }) => day >= ofAll.firstDay)
                    .map(({ day, cents }) => ({ day, cents: -part(cents ?? BigInt(0)) })),
                })
              : null,
        });
      }
    }
  }
  return found;
}
