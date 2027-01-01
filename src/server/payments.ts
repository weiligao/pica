/** The payments of all accounts together. Everyone who signs in sees all of them. */
import "server-only";
import { and, desc, eq, gt, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import {
  OPEN_CATEGORY,
  OPEN_HOLDER,
  searchWords,
  type FoundPayments,
  type PaymentFilters,
  type PaymentPlace,
} from "@/lib/payments";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { asUser } from "@/server/db/client";
import { accounts, banks, payeeCategories, paymentCategories, payments, statements } from "@/server/db/schema";
import { account } from "@/server/figures";

const AT_ONCE = 50;

/** The years with payments, newest first. */
export const paymentYears = (userId: string): Promise<string[]> =>
  asUser(userId, async (db) => {
    const year = sql<string>`to_char(${payments.day}, 'YYYY')`;
    const found = await db.selectDistinct({ year }).from(payments).orderBy(desc(year));
    return found.map((row) => row.year);
  });

/** The newest payments that match, or those that follow `after`. */
export const findPayments = (
  userId: string,
  { text = "", accountId, holder, firstDay, lastDay, direction, category }: PaymentFilters = {},
  after?: PaymentPlace,
): Promise<FoundPayments> =>
  asUser(userId, async (db) => {
    const matches = and(
      ...searchWords(text).map(({ word, amount }) =>
        or(
          // Not LIKE, where "%" and "_" mean something else.
          sql`strpos(lower(${payments.text}), lower(${word})) > 0`,
          amount === null ? undefined : sql`abs(${payments.amount}) = ${amount}::numeric`,
        ),
      ),
      accountId ? eq(statements.accountId, accountId) : undefined,
      holder === OPEN_HOLDER ? isNull(accounts.holderId) : undefined,
      holder && holder !== OPEN_HOLDER ? eq(accounts.holderId, holder) : undefined,
      firstDay ? gte(payments.day, firstDay) : undefined,
      lastDay ? lte(payments.day, lastDay) : undefined,
      direction === "in" ? gt(payments.amount, "0") : undefined,
      direction === "out" ? lt(payments.amount, "0") : undefined,
      category === OPEN_CATEGORY ? isNull(categoryOfPayment) : undefined,
      category && category !== OPEN_CATEGORY ? eq(categoryOfPayment, category) : undefined,
    );
    const [counted] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .where(matches);
    const found = await db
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
    return { total: counted?.total ?? 0, payments: found };
  });
