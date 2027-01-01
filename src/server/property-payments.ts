/** Which payments belong to a property, and what is left of its rent. Everybody in the family assigns them (`asUser`). */
import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { isLoan } from "@/lib/accounts";
import { inCurrency } from "@/lib/flows";
import { fromCents, type Cents } from "@/lib/import/amounts";
import { dividedByValue } from "@/lib/properties";
import { daysWithout, interestIn, rentPartOf, yearUpTo, type RentLeft } from "@/lib/rent";
import type { propertiesFor } from "@/server/accounts";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { ratesForPayments } from "@/server/currencies";
import { asUser } from "@/server/db/client";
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

/** To join `payeeProperties`. */
export const isPayeeForProperty = sql`${payeeProperties.payee} = lower(${payments.payee})`;

/** With both tables joined: what somebody chose for the payment itself, also none, then for its payee. */
export const belongsToProperty = sql<
  string | null
>`CASE WHEN ${paymentProperties.paymentId} IS NULL THEN ${payeeProperties.propertyId} ELSE ${paymentProperties.propertyId} END`;

/**
 * Assigns a payment, or every payment with its payee, to a property, or to none. Returns whether there is such a
 * payment, payee and property.
 */
export const assignPayment = (
  userId: string,
  paymentId: string,
  propertyId: string | null,
  isForPayee: boolean,
): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [payment] = await db
      .select({ payee: sql<string | null>`lower(${payments.payee})` })
      .from(payments)
      .where(eq(payments.id, paymentId));
    if (!payment || (propertyId !== null && !(await db.$count(properties, eq(properties.id, propertyId))))) {
      return false;
    }
    if (!isForPayee) {
      await db
        .insert(paymentProperties)
        .values({ paymentId, propertyId })
        .onConflictDoUpdate({ target: paymentProperties.paymentId, set: { propertyId } });
      return true;
    }
    if (payment.payee === null) {
      return false;
    }
    await db
      .insert(payeeProperties)
      .values({ payee: payment.payee, propertyId })
      .onConflictDoUpdate({ target: payeeProperties.payee, set: { propertyId } });
    // Otherwise an earlier choice for this one alone would still count.
    await db.delete(paymentProperties).where(eq(paymentProperties.paymentId, paymentId));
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
        count: sql<number>`(count(*) OVER (PARTITION BY ${key}))::int`.as("count"),
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(payeeProperties, isPayeeForProperty)
      .leftJoin(paymentProperties, eq(paymentProperties.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(
        and(
          inArray(categoryOfPayment, ["rental_income", "property_upkeep"]),
          isNull(payeeProperties.payee),
          isNull(paymentProperties.paymentId),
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
 * with its payments, as newer ones aren't known yet. Null without any payment.
 */
export async function rentOf(
  userId: string,
  { id, currency, mortgageIds }: Property,
  all: Property[],
): Promise<RentLeft | null> {
  const { assigned, periods, noted, interest, mortgages } = await asUser(userId, async (db) => {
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
      .leftJoin(payeeProperties, isPayeeForProperty)
      .leftJoin(paymentProperties, eq(paymentProperties.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(and(eq(belongsToProperty, id), isNull(companyExpenses.paymentId)))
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
      assigned: ofProperty,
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
  if (!last) {
    return null;
  }
  const year = yearUpTo(last);
  const counted = assigned.flatMap((payment) => {
    const part = isLoan(payment.type) ? null : rentPartOf(payment);
    const isInYear = payment.day >= year.firstDay && payment.day <= year.lastDay;
    return part && isInYear ? [{ ...payment, part }] : [];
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
        return sum === null ? [] : [{ day, sum: sum === "0.00" ? sum : `-${sum}`, currency: mortgage.currency }];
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
    accountsWithout: [...Map.groupBy(periods, ({ account }) => account.id)].flatMap(([accountId, ofAccount]) => {
      const without = daysWithout(
        ofAccount,
        noted.filter((each) => each.accountId === accountId),
        year,
      );
      const [first] = ofAccount;
      return first && without.length > 0 ? [{ account: first.account, without }] : [];
    }),
    mortgagesWithout: ofMortgages
      .filter(({ without, isUnknown }) => without.length > 0 && !isUnknown)
      .map(({ mortgage, without }) => ({ account: mortgage, without })),
    mortgagesUnknown: ofMortgages.filter(({ isUnknown }) => isUnknown).map(({ mortgage }) => mortgage),
  };
}
