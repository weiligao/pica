/** The payments of all accounts together. Everyone who signs in sees all of them. */
import "server-only";
import { and, asc, desc, eq, gt, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import { flowsOf, onlyMoves, type Scope } from "@/lib/flows";
import { addDays } from "@/lib/import/periods";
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
import { ratesBetween, totalsCurrencyOf } from "@/server/currencies";
import { asUser } from "@/server/db/client";
import { accounts, banks, payeeCategories, paymentCategories, payments, statements } from "@/server/db/schema";
import { account } from "@/server/figures";
import { transfersFor } from "@/server/transfers";

const AT_ONCE = 50;

/** The years with payments, newest first. */
export const paymentYears = (userId: string): Promise<string[]> =>
  asUser(userId, async (db) => {
    const year = sql<string>`to_char(${payments.day}, 'YYYY')`;
    const found = await db.selectDistinct({ year }).from(payments).orderBy(desc(year));
    return found.map((row) => row.year);
  });

const matching = ({ text = "", accountId, holder, firstDay, lastDay, direction, category }: PaymentFilters) =>
  and(
    ...searchWords(text).map(({ word, amount }) =>
      or(
        // Not LIKE, where "%" and "_" mean something else.
        sql`strpos(lower(${payments.text}), lower(${word})) > 0`,
        amount === null ? undefined : sql`abs(${payments.amount}) = ${amount}::numeric`,
      ),
    ),
    ofAccounts({ accountId, holder }),
    firstDay ? gte(payments.day, firstDay) : undefined,
    lastDay ? lte(payments.day, lastDay) : undefined,
    direction === "in" ? gt(payments.amount, "0") : undefined,
    direction === "out" ? lt(payments.amount, "0") : undefined,
    category === OPEN_CATEGORY ? isNull(categoryOfPayment) : undefined,
    category && category !== OPEN_CATEGORY ? eq(categoryOfPayment, category) : undefined,
  );
const ofAccounts = ({ accountId, holder }: PaymentFilters) =>
  and(
    accountId ? eq(accounts.id, accountId) : undefined,
    holder === OPEN_HOLDER ? isNull(accounts.holderId) : undefined,
    holder && holder !== OPEN_HOLDER ? eq(accounts.holderId, holder) : undefined,
  );
const scopeOf = ({ accountId, holder }: PaymentFilters): Scope => {
  if (accountId) {
    return "account";
  }
  return holder ? "person" : "family";
};

/** Rates are only published on working days; this reaches back over the longest holidays. */
const DAYS_BEFORE = 10;

/** What all payments that match add up to, in the person's currency for totals. */
async function sumsOf(userId: string, filters: PaymentFilters): Promise<PaymentSums> {
  const { found, inScope } = await asUser(userId, async (db) => ({
    found: await db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        category: categoryOfPayment,
        type: accounts.type,
        currency: accounts.currency,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .where(matching(filters))
      .orderBy(asc(payments.day)),
    inScope: new Set(
      (await db.select({ id: accounts.id }).from(accounts).where(ofAccounts(filters))).map(({ id }) => id),
    ),
  }));
  const transfers = await transfersFor(userId);
  const counted = found.filter((payment) => {
    const other = transfers.get(payment.id)?.account;
    return !onlyMoves(payment, scopeOf(filters), other && { type: other.type, isInScope: inScope.has(other.id) });
  });
  const currency = await totalsCurrencyOf(userId);
  const others = [...new Set(counted.map((payment) => payment.currency))].filter((each) => each !== currency);
  const [first, last] = [counted[0], counted.at(-1)];
  const rates =
    first && last && others.length > 0
      ? await ratesBetween(addDays(first.day, -DAYS_BEFORE), last.day, [...others, currency])
      : [];
  const sums = counted.map(({ day, amount, currency: paidIn }) => ({ day, sum: amount, currency: paidIn }));
  return { ...flowsOf(sums, currency, rates), leftOut: found.length - counted.length };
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
        account,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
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
