/** The payments of all accounts together. Everyone who signs in sees all of them. */
import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, lt, lte, or, sql } from "drizzle-orm";
import { flowsOf, inCurrency, isCash, onlyMoves, type Scope } from "@/lib/flows";
import { fromCents, toCents } from "@/lib/import/amounts";
import { monthlySums, monthsOf } from "@/lib/months";
import {
  OPEN_CATEGORY,
  OPEN_HOLDER,
  searchWords,
  type FoundPayments,
  type PaymentFilters,
  type PaymentPlace,
  type PaymentSums,
} from "@/lib/payments";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { isCompanyExpense, partsOfSalaries } from "@/server/company-expenses";
import { ratesForPayments, totalsCurrencyOf } from "@/server/currencies";
import { asUser } from "@/server/db/client";
import {
  absences,
  accounts,
  banks,
  companyExpenses,
  payeeCategories,
  paymentCategories,
  payments,
  statements,
} from "@/server/db/schema";
import { account } from "@/server/figures";
import { transfersFor } from "@/server/transfers";

const AT_ONCE = 50;
/** "open" is no category, so it can stand for none. */
const categoryOrOpen = sql<string>`coalesce(${categoryOfPayment}, ${OPEN_CATEGORY})`;

/** The years with payments, newest first. */
export const paymentYears = (userId: string): Promise<string[]> =>
  asUser(userId, async (db) => {
    const year = sql<string>`to_char(${payments.day}, 'YYYY')`;
    const found = await db.selectDistinct({ year }).from(payments).orderBy(desc(year));
    return found.map((row) => row.year);
  });

/** The categories with the most payments; `OPEN_CATEGORY` stands for none. */
export const commonCategories = (userId: string): Promise<string[]> =>
  asUser(userId, async (db) => {
    const category = categoryOrOpen.as("category");
    const found = await db
      .select({ category })
      .from(payments)
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .groupBy(sql`1`)
      .orderBy(desc(sql`count(*)`), sql`1`)
      .limit(6);
    return found.map((row) => row.category);
  });

const matching = ({ text = "", accountIds, holders, firstDay, lastDay, direction, categories }: PaymentFilters) =>
  and(
    ...searchWords(text).map(({ word, amount }) =>
      or(
        // Not LIKE, where "%" and "_" mean something else.
        sql`strpos(lower(${payments.text}), lower(${word})) > 0`,
        amount === null ? undefined : sql`abs(${payments.amount}) = ${amount}::numeric`,
      ),
    ),
    ofAccounts({ accountIds, holders }),
    firstDay ? gte(payments.day, firstDay) : undefined,
    lastDay ? lte(payments.day, lastDay) : undefined,
    direction === "in" ? gt(payments.amount, "0") : undefined,
    direction === "out" ? lt(payments.amount, "0") : undefined,
    categories ? inArray(categoryOrOpen, categories) : undefined,
  );
const ofAccounts = ({ accountIds, holders }: PaymentFilters) =>
  and(
    accountIds ? inArray(accounts.id, accountIds) : undefined,
    holders ? inArray(sql`coalesce(${accounts.holderId}, ${OPEN_HOLDER})`, holders) : undefined,
  );
const scopeOf = ({ accountIds, holders }: PaymentFilters): Scope => {
  if (accountIds) {
    return "accounts";
  }
  return holders ? "people" : "family";
};

/** What all payments that match add up to, in the person's currency for totals. */
export async function sumsOf(userId: string, filters: PaymentFilters): Promise<PaymentSums> {
  const { found, inScope, periods, noted, parts } = await asUser(userId, async (db) => ({
    found: await db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        category: categoryOfPayment,
        type: accounts.type,
        currency: accounts.currency,
        accountId: accounts.id,
        holder: accounts.holderId,
        isCompanyExpense,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(matching(filters))
      .orderBy(asc(payments.day)),
    inScope: await db.select({ id: accounts.id, type: accounts.type }).from(accounts).where(ofAccounts(filters)),
    periods: await db
      .select({ accountId: statements.accountId, firstDay: statements.firstDay, lastDay: statements.lastDay })
      .from(statements)
      // A depot's statements have no payments that could be missing.
      .where(eq(statements.kind, "movements")),
    noted: await db.select().from(absences),
    parts: await partsOfSalaries(db),
  }));
  const transfers = await transfersFor(userId);
  const own = found.filter((payment) => !payment.isCompanyExpense);
  const counted = own.filter((payment) => {
    const other = transfers.get(payment.id)?.account;
    return !onlyMoves(
      payment,
      scopeOf(filters),
      other && { type: other.type, isInScope: inScope.some(({ id }) => id === other.id) },
    );
  });
  const currency = await totalsCurrencyOf(userId);
  const rates = await ratesForPayments(counted, currency);
  const converted = inCurrency(
    counted.map(({ amount, holder, ...payment }) => ({
      ...payment,
      // Without what paid expenses back.
      sum: fromCents(toCents(amount) - toCents(parts.get(payment.id) ?? "0.00")),
      holder: holder ?? OPEN_HOLDER,
      month: payment.day.slice(0, 7),
    })),
    currency,
    rates,
  );
  return {
    ...flowsOf(converted, currency),
    leftOut: own.length - counted.length,
    companyExpenses: found.length - own.length,
    hasSalaryParts: counted.some(({ id }) => parts.has(id)),
    months: monthsOf(
      inScope.map(({ id, type }) => ({
        id,
        statements: periods.filter(({ accountId }) => accountId === id),
        absences: noted.filter(({ accountId }) => accountId === id),
        // Others may get only one statement a year, so months would be marked until it comes.
        isMarked: filters.accountIds !== undefined || isCash(type),
      })),
      filters,
    ),
    monthly: monthlySums(converted),
  };
}

/** The newest payments that match, with what all of them add up to, or those that follow `after`. */
export async function findPayments(
  userId: string,
  filters: PaymentFilters = {},
  after?: PaymentPlace,
): Promise<FoundPayments> {
  const sums = after ? null : await sumsOf(userId, filters);
  const found = await asUser(userId, async (db) => {
    const matches = matching(filters);
    const [counted] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .where(matches);
    const shown = await db
      .select({
        id: payments.id,
        day: payments.day,
        statementId: payments.statementId,
        position: payments.position,
        amount: payments.amount,
        text: payments.text,
        category: categoryOfPayment,
        isCompanyExpense,
        account,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .where(
        and(
          matches,
          after &&
            sql`(${payments.day}, ${payments.statementId}, ${payments.position}) < (${after.day}::date, ${after.statementId}::uuid, ${after.position}::int)`,
        ),
      )
      .orderBy(desc(payments.day), desc(payments.statementId), desc(payments.position))
      .limit(AT_ONCE);
    return { total: counted?.total ?? 0, payments: shown };
  });
  return { ...found, sums };
}
