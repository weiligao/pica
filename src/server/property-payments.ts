/** Which payments belong to a property, and what is left of its rent. Everybody in the family assigns them (`asUser`). */
import "server-only";
import { and, asc, desc, eq, exists, inArray, isNotNull, isNull, notExists, or, sql, type SQL } from "drizzle-orm";
import { isLoan } from "@/lib/accounts";
import { inCurrency } from "@/lib/flows";
import { fromCents, type Cents } from "@/lib/import/amounts";
import { dividedByValue, latestUpTo, sharesOfDebt } from "@/lib/properties";
import type { Days } from "@/lib/import/missing";
import { daysNoted, daysWithout, interestIn, rentPartOf, yearUpTo, type RentLeft } from "@/lib/rent";
import type { propertiesFor } from "@/server/accounts";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { ratesForPayments } from "@/server/currencies";
import { asUser, type Db } from "@/server/db/client";
import {
  absences,
  accounts,
  banks,
  companyExpenses,
  payeeCategories,
  payeeProperties,
  paymentCategories,
  paymentProperties,
  payments,
  properties,
  statements,
  terms,
} from "@/server/db/schema";

/** A property a payment belongs to, and how much of it compared with the others. */
interface ChosenPart {
  propertyId: string;
  weight: string;
}

/** What somebody chose for the payment itself, and for its payee. Each can be "none", a row without a property. */
const ownRows = (db: Db) => db.select().from(paymentProperties).where(eq(paymentProperties.paymentId, payments.id));
const payeeRows = (db: Db) =>
  db
    .select()
    .from(payeeProperties)
    .where(eq(payeeProperties.payee, sql`lower(${payments.payee})`));

/** Whether a payment belongs to a property, or to this one: by its own choice, otherwise by its payee's. */
export const isAssigned = (db: Db, propertyId?: string) =>
  or(
    exists(
      db
        .select()
        .from(paymentProperties)
        .where(
          and(
            eq(paymentProperties.paymentId, payments.id),
            propertyId ? eq(paymentProperties.propertyId, propertyId) : isNotNull(paymentProperties.propertyId),
          ),
        ),
    ),
    and(
      notExists(ownRows(db)),
      exists(
        db
          .select()
          .from(payeeProperties)
          .where(
            and(
              eq(payeeProperties.payee, sql`lower(${payments.payee})`),
              propertyId ? eq(payeeProperties.propertyId, propertyId) : isNotNull(payeeProperties.propertyId),
            ),
          ),
      ),
    ),
  );

/** Whether nobody has said yet which property a payment belongs to, or that it belongs to none. */
export const isUndecided = (db: Db) => and(notExists(payeeRows(db)), notExists(ownRows(db)));

/** What of each payment belongs to which property, if any: by its own choice, otherwise by its payee's. */
export async function partsOfPayments(db: Db, where: SQL | undefined) {
  const order = [asc(properties.createdAt), asc(properties.id)];
  const own = await db
    .select({
      paymentId: payments.id,
      amount: payments.amount,
      propertyId: properties.id,
      weight: paymentProperties.weight,
    })
    .from(payments)
    .innerJoin(paymentProperties, eq(paymentProperties.paymentId, payments.id))
    .innerJoin(properties, eq(properties.id, paymentProperties.propertyId))
    .where(where)
    .orderBy(...order);
  const ofPayees = await db
    .select({
      paymentId: payments.id,
      amount: payments.amount,
      propertyId: properties.id,
      weight: payeeProperties.weight,
    })
    .from(payments)
    .innerJoin(payeeProperties, eq(payeeProperties.payee, sql`lower(${payments.payee})`))
    .innerJoin(properties, eq(properties.id, payeeProperties.propertyId))
    .where(and(where, notExists(ownRows(db))))
    .orderBy(...order);
  return new Map(
    [...Map.groupBy([...own, ...ofPayees], ({ paymentId }) => paymentId)].map(([paymentId, chosen]) => [
      paymentId,
      dividedByValue(
        chosen[0]?.amount ?? "0.00",
        chosen.map(({ propertyId, weight }) => ({ propertyId, value: weight })),
      ).map(({ propertyId, value, amount }) => ({ propertyId, weight: value, amount })),
    ]),
  );
}

/**
 * Assigns a payment, or every payment with its payee, to properties, or to none. Returns whether there is such a
 * payment, payee and property.
 */
export const assignPayment = (
  userId: string,
  paymentId: string,
  chosen: ChosenPart[],
  isForPayee: boolean,
): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [payment] = await db
      .select({ payee: sql<string | null>`lower(${payments.payee})` })
      .from(payments)
      .where(eq(payments.id, paymentId));
    const ids = chosen.map(({ propertyId }) => propertyId);
    if (!payment || (await db.$count(properties, inArray(properties.id, ids))) < ids.length) {
      return false;
    }
    const rows = chosen.length > 0 ? chosen : [{ propertyId: null }];
    const { payee } = payment;
    if (isForPayee && payee === null) {
      return false;
    }
    // For the payee, an earlier choice for this one alone would still count.
    await db.delete(paymentProperties).where(eq(paymentProperties.paymentId, paymentId));
    if (isForPayee && payee !== null) {
      await db.delete(payeeProperties).where(eq(payeeProperties.payee, payee));
      await db.insert(payeeProperties).values(rows.map((row) => ({ payee, ...row })));
    } else {
      await db.insert(paymentProperties).values(rows.map((row) => ({ paymentId, ...row })));
    }
    return true;
  });

/** Rent and upkeep nobody has assigned yet: the newest payment of each payee, and each one without a payee. */
export const unassignedPayments = (userId: string) =>
  asUser(userId, async (db) => {
    const key = sql`coalesce(lower(${payments.payee}), ${payments.id}::text)`;
    const newest = db
      .selectDistinctOn([key], {
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        text: payments.text,
        payee: payments.payee,
        currency: accounts.currency,
        accountId: statements.accountId,
        statementId: payments.statementId,
        count: sql<number>`(count(*) OVER (PARTITION BY ${key}))::int`.as("count"),
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(
        and(
          inArray(categoryOfPayment, ["rental_income", "property_upkeep"]),
          isUndecided(db),
          isNull(companyExpenses.paymentId),
        ),
      )
      .orderBy(key, desc(payments.day), desc(payments.id))
      .as("newest");
    return db.select().from(newest).orderBy(desc(newest.day), asc(newest.id));
  });

type Property = Awaited<ReturnType<typeof propertiesFor>>[number];

/**
 * What is left of a property's rent, in its currency: for the twelve months up to the latest statement of an account
 * with its payments, as newer ones aren't known yet. Null without any payment. Or for the days asked for, never null.
 */
export async function rentOf(
  userId: string,
  { id, currency, mortgageIds, shares, mortgages: debts }: Property,
  all: Property[],
  asked?: Days,
): Promise<RentLeft | null> {
  const { found, ofProperties, periods, noted, interest, mortgages } = await asUser(userId, async (db) => {
    const isOfProperty = isAssigned(db, id);
    const ofProperty = await db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        text: payments.text,
        category: categoryOfPayment,
        statementId: payments.statementId,
        currency: accounts.currency,
        accountId: accounts.id,
        type: accounts.type,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(
        and(
          isOfProperty,
          isNull(companyExpenses.paymentId),
          // Comes from the loan's documents, so its account needs no statements here.
          sql`${categoryOfPayment} IS DISTINCT FROM 'loan_interest'`,
        ),
      )
      .orderBy(desc(payments.day), desc(payments.id));
    const accountIds = [...new Set(ofProperty.map(({ accountId }) => accountId))];
    const named = {
      id: accounts.id,
      bank: banks.name,
      type: accounts.type,
      lastDigits: accounts.lastDigits,
      currency: accounts.currency,
      name: accounts.name,
    };
    return {
      found: ofProperty,
      ofProperties: await partsOfPayments(db, isOfProperty),
      periods: await db
        .select({ firstDay: statements.firstDay, lastDay: statements.lastDay, account: named })
        .from(statements)
        .innerJoin(accounts, eq(accounts.id, statements.accountId))
        .innerJoin(banks, eq(banks.id, accounts.bankId))
        .where(and(inArray(statements.accountId, accountIds), eq(statements.kind, "movements")))
        .orderBy(asc(accounts.createdAt), asc(accounts.id)),
      noted: await db.select().from(absences).where(inArray(absences.accountId, accountIds)),
      interest: await db
        .select({
          accountId: statements.accountId,
          firstDay: sql<string>`${terms.interestFrom}`,
          lastDay: sql<string>`${terms.interestTo}`,
          amount: sql<string>`${terms.interest}`,
        })
        .from(terms)
        .innerJoin(statements, eq(statements.id, terms.statementId))
        .where(
          and(
            inArray(statements.accountId, mortgageIds),
            isNotNull(terms.interest),
            isNotNull(terms.interestFrom),
            isNotNull(terms.interestTo),
          ),
        )
        // Of two for the same days, the later one counts.
        .orderBy(desc(statements.lastDay)),
      mortgages: await db
        .select(named)
        .from(accounts)
        .innerJoin(banks, eq(banks.id, accounts.bankId))
        .where(inArray(accounts.id, mortgageIds))
        .orderBy(asc(accounts.createdAt), asc(accounts.id)),
    };
  });
  const last = periods
    .map(({ lastDay }) => lastDay)
    .sort()
    .at(-1);
  const year = asked ?? (last ? yearUpTo(last) : null);
  if (!year) {
    return null;
  }
  const counted = found.flatMap((payment) => {
    const part = isLoan(payment.type) ? null : rentPartOf(payment);
    const isInYear = payment.day >= year.firstDay && payment.day <= year.lastDay;
    const own = ofProperties.get(payment.id)?.find((each) => each.propertyId === id);
    return part && isInYear && own ? [{ ...payment, part, amount: own.amount, whole: payment.amount }] : [];
  });

  const ofMortgages = mortgages.map((mortgage) => {
    const { parts, without } = interestIn(
      interest.filter(({ accountId }) => accountId === mortgage.id),
      year,
    );
    const shared = all.filter((each) => each.mortgageIds.includes(mortgage.id));
    const worth = shared.flatMap((each) => (each.value ? [{ id: each.id, value: each.value.value }] : []));
    // Divided like the debt. For this property alone, its value doesn't matter.
    const isDivided = shared.length > 1;
    const own = (amount: string) =>
      isDivided ? (dividedByValue(amount, worth).find((each) => each.id === id)?.amount ?? null) : amount;
    return {
      mortgage,
      without,
      isUnknown: isDivided && !worth.some((each) => each.id === id),
      parts: parts.flatMap(({ day, amount }) => {
        const sum = own(amount);
        return sum === null
          ? []
          : [{ day, sum: sum === "0.00" ? sum : `-${sum}`, currency: mortgage.currency, accountId: mortgage.id }];
      }),
    };
  });

  const paid = counted.map((payment) => ({ ...payment, sum: payment.amount }));
  const interestPaid = ofMortgages.flatMap(({ parts }) => parts);
  const rates = await ratesForPayments([...paid, ...interestPaid], currency);
  const together = (some: { day: string; sum: string; currency: string }[]): Cents | null =>
    inCurrency(some, currency, rates).reduce<Cents | null>(
      (sum, { cents }) => (sum === null || cents === null ? null : sum + cents),
      BigInt(0),
    );
  const rent = together(paid.filter(({ part }) => part === "rent"));
  const costs = together(paid.filter(({ part }) => part === "cost"));
  const loans = together(interestPaid);
  const ownersOn = (day: string) => latestUpTo(shares, day, ({ firstDay }) => firstDay)?.shares ?? [];
  const gaps = (daysOf: typeof daysWithout) =>
    [...Map.groupBy(periods, ({ account }) => account.id)].flatMap(([accountId, ofAccount]) => {
      const without = daysOf(
        ofAccount,
        noted.filter((each) => each.accountId === accountId),
        year,
      );
      const [first] = ofAccount;
      return first && without.length > 0 ? [{ account: first.account, without }] : [];
    });
  const inOwn = (cents: Cents | null) => (cents === null ? null : fromCents(cents));
  return {
    year,
    figures:
      rent === null || costs === null || loans === null
        ? null
        : {
            rent: fromCents(rent),
            costs: fromCents(costs),
            interest: mortgages.length > 0 ? fromCents(loans) : null,
            left: fromCents(rent + costs + loans),
          },
    payments: counted,
    entries: [
      ...inCurrency(paid, currency, rates).flatMap(({ part, category, day, cents }) =>
        part === "unclear" ? [] : [{ what: part, category, amount: inOwn(cents), shares: ownersOn(day) }],
      ),
      ...inCurrency(interestPaid, currency, rates).map(({ accountId, day, cents }) => ({
        what: "interest" as const,
        category: "loan_interest" as const,
        amount: inOwn(cents),
        shares: sharesOfDebt(debts.find((debt) => debt.id === accountId)?.borrowers ?? [], ownersOn(day)),
      })),
    ],
    accountsWithout: gaps(daysWithout),
    accountsNoted: gaps(daysNoted),
    mortgagesWithout: ofMortgages
      .filter(({ without, isUnknown }) => without.length > 0 && !isUnknown)
      .map(({ mortgage, without }) => ({ account: mortgage, without })),
    mortgagesUnknown: ofMortgages.filter(({ isUnknown }) => isUnknown).map(({ mortgage }) => mortgage),
  };
}
