/** Work expenses. Everybody in the family marks them, like categories; Postgres checks that again (`asUser`). */
import "server-only";
import { aliasedTable, and, asc, eq, gt, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { fromCents, toCents } from "@/lib/import/amounts";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { asUser, type Db } from "@/server/db/client";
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

const salary = aliasedTable(payments, "salary");

/** How much of a payment paid expenses back, by its ID, as a positive amount. Only for salaries with such a part. */
export async function partsOfSalaries(db: Db): Promise<Map<string, string>> {
  const found = await db
    .select({ id: companyExpenses.salaryId, part: sql<string>`(-sum(${payments.amount}))::text` })
    .from(companyExpenses)
    .innerJoin(payments, eq(payments.id, companyExpenses.paymentId))
    .where(isNotNull(companyExpenses.salaryId))
    .groupBy(companyExpenses.salaryId);
  return new Map(found.flatMap(({ id, part }) => (id ? [[id, part]] : [])));
}

const without = (amount: string, part = "0.00") => fromCents(toCents(amount) - toCents(part));

/** Every payment of income that could have paid expenses back, newest last, with what is left of it for that. */
export const salariesFor = (userId: string) =>
  asUser(userId, async (db) => {
    const parts = await partsOfSalaries(db);
    const found = await db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        currency: accounts.currency,
        holderId: accounts.holderId,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(and(eq(categoryOfPayment, "income"), gt(payments.amount, "0"), isNull(companyExpenses.paymentId)))
      .orderBy(asc(payments.day), asc(payments.id));
    return found.map(({ amount, ...payment }) => ({ ...payment, left: without(amount, parts.get(payment.id)) }));
  });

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
        isRepaid: sql<boolean>`${companyExpenses.isRepaid} OR ${companyExpenses.salaryId} IS NOT NULL`,
        salaryDay: salary.day,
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
      .leftJoin(salary, eq(salary.id, companyExpenses.salaryId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .orderBy(asc(users.name), asc(payments.day)),
  );

/** Marks a payment, or takes the mark away. Returns whether there is such a payment; a salary with a part can't be one. */
export const markPayment = (userId: string, paymentId: string, isCompanyExpense: boolean): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [payment] = await db.select({ id: payments.id }).from(payments).where(eq(payments.id, paymentId));
    if (!payment || (isCompanyExpense && (await partsOfSalaries(db)).has(paymentId))) {
      return false;
    }
    if (isCompanyExpense) {
      await db.insert(companyExpenses).values({ paymentId }).onConflictDoNothing();
    } else {
      await db.delete(companyExpenses).where(eq(companyExpenses.paymentId, paymentId));
    }
    return true;
  });

/** Takes the mark away from expenses the employer declined: they are the family's own then. Returns whether there were any. */
export const decline = (userId: string, paymentIds: string[]): Promise<boolean> =>
  asUser(userId, async (db) => {
    const declined = await db
      .delete(companyExpenses)
      .where(inArray(companyExpenses.paymentId, paymentIds))
      .returning({ id: companyExpenses.paymentId });
    return declined.length > 0;
  });

/** Notes whether expenses were paid back. Returns whether any of them is marked as one. */
export const setRepaid = (userId: string, paymentIds: string[], isRepaid: boolean): Promise<boolean> =>
  asUser(userId, async (db) => {
    const changed = await db
      .update(companyExpenses)
      .set({ isRepaid, salaryId: null })
      .where(inArray(companyExpenses.paymentId, paymentIds))
      .returning({ id: companyExpenses.paymentId });
    return changed.length > 0;
  });

/**
 * Notes that expenses were paid back with a salary: those of its account's holder in its currency. Returns whether there
 * are any, and whether the salary is high enough.
 */
export const setRepaidWith = (userId: string, paymentIds: string[], salaryId: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    const ofPayment = { amount: payments.amount, currency: accounts.currency, holderId: accounts.holderId };
    const [paid] = await db
      .select(ofPayment)
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(and(eq(payments.id, salaryId), isNull(companyExpenses.paymentId)));
    if (!paid) {
      return false;
    }
    const marked = await db
      .select({ id: payments.id, salaryId: companyExpenses.salaryId, ...ofPayment })
      .from(companyExpenses)
      .innerJoin(payments, eq(payments.id, companyExpenses.paymentId))
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .where(lt(payments.amount, "0"));
    const ids = marked
      .filter(
        ({ id, currency, holderId }) =>
          paymentIds.includes(id) && currency === paid.currency && holderId === paid.holderId,
      )
      .map(({ id }) => id);
    const left = marked
      .filter((expense) => expense.salaryId === salaryId || ids.includes(expense.id))
      .reduce((rest, { amount }) => rest + toCents(amount), toCents(paid.amount));
    if (ids.length === 0 || left < BigInt(0)) {
      return false;
    }
    await db.update(companyExpenses).set({ isRepaid: false, salaryId }).where(inArray(companyExpenses.paymentId, ids));
    return true;
  });
