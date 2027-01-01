/** Work expenses. Everybody in the family marks them, like categories; Postgres checks that again (`asUser`). */
import "server-only";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { asUser } from "@/server/db/client";
import {
  accounts,
  companyExpenses,
  payeeCategories,
  paymentCategories,
  payments,
  statements,
  users,
} from "@/server/db/schema";

/** Whether a payment is marked, with `companyExpenses` joined. */
export const isCompanyExpense = sql<boolean>`${companyExpenses.paymentId} IS NOT NULL`;

/** Every marked payment. It is its account's holder who paid, and who gets it back. */
export const markedPayments = (userId: string) =>
  asUser(userId, (db) =>
    db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        text: payments.text,
        payee: payments.payee,
        category: categoryOfPayment,
        isRepaid: companyExpenses.isRepaid,
        currency: accounts.currency,
        accountId: accounts.id,
        statementId: payments.statementId,
        holder: { id: users.id, name: users.name },
      })
      .from(companyExpenses)
      .innerJoin(payments, eq(payments.id, companyExpenses.paymentId))
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(users, eq(users.id, accounts.holderId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .orderBy(asc(users.name), asc(payments.day)),
  );

/** Marks a payment, or takes the mark away. Returns whether there is such a payment. */
export const markPayment = (userId: string, paymentId: string, isCompanyExpense: boolean): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [payment] = await db.select({ id: payments.id }).from(payments).where(eq(payments.id, paymentId));
    if (!payment) {
      return false;
    }
    if (isCompanyExpense) {
      await db.insert(companyExpenses).values({ paymentId }).onConflictDoNothing();
    } else {
      await db.delete(companyExpenses).where(eq(companyExpenses.paymentId, paymentId));
    }
    return true;
  });

/** Notes whether expenses were paid back. Returns whether any of them is marked as one. */
export const setRepaid = (userId: string, paymentIds: string[], isRepaid: boolean): Promise<boolean> =>
  asUser(userId, async (db) => {
    const changed = await db
      .update(companyExpenses)
      .set({ isRepaid })
      .where(inArray(companyExpenses.paymentId, paymentIds))
      .returning({ id: companyExpenses.paymentId });
    return changed.length > 0;
  });
