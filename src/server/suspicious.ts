/** Payments that stand out. Worked out on every visit; stored is only what somebody looked at. Postgres checks access again (`asUser`). */
import "server-only";
import { and, asc, eq, inArray, notInArray, or, isNull } from "drizzle-orm";
import { ACCOUNT_TYPES } from "@/lib/accounts";
import type { Category } from "@/lib/categories";
import { isCash } from "@/lib/flows";
import { LIMIT_NAMES, LIMITS, limitsWith, suspicious, type Limits, type Suspicion } from "@/lib/suspicious";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { isCompanyExpense } from "@/server/company-expenses";
import { asUser, type Db } from "@/server/db/client";
import {
  accounts,
  banks,
  companyExpenses,
  payeeCategories,
  paymentCategories,
  paymentChecks,
  payments,
  statements,
  suspicionLimits,
  users,
} from "@/server/db/schema";
import { account } from "@/server/figures";
import { transfersFor } from "@/server/transfers";

const TRANSFERS: Category[] = ["own_transfer", "family_transfer", "card_settlement"];

async function limitsOf(db: Db): Promise<Limits> {
  const changed = await db.select().from(suspicionLimits);
  return limitsWith(Object.fromEntries(changed.map(({ name, value }) => [name, value])));
}
export const suspicionLimitsFor = (userId: string) => asUser(userId, limitsOf);

/** Sets the limits for the whole family. The usual ones aren't stored, so that they follow if Pica's change. */
export const saveSuspicionLimits = (userId: string, limits: Limits): Promise<void> =>
  asUser(userId, async (db) => {
    for (const name of LIMIT_NAMES) {
      const value = limits[name];
      if (value === LIMITS[name].usual) {
        await db.delete(suspicionLimits).where(eq(suspicionLimits.name, name));
      } else {
        await db
          .insert(suspicionLimits)
          .values({ name, value })
          .onConflictDoUpdate({ target: suspicionLimits.name, set: { value } });
      }
    }
  });

/** All payments of accounts for spending, without transfers, the oldest first, and the days their statements cover. */
export async function paymentsWithoutTransfers(userId: string) {
  const transfers = await transfersFor(userId);
  const { found, covered } = await asUser(userId, async (db) => ({
    found: await db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        text: payments.text,
        payee: payments.payee,
        category: categoryOfPayment,
        statementId: payments.statementId,
        isCompanyExpense,
        account,
        holder: { id: users.id, name: users.name },
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .leftJoin(users, eq(users.id, accounts.holderId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(
        and(
          inArray(accounts.type, ACCOUNT_TYPES.filter(isCash)),
          or(isNull(categoryOfPayment), notInArray(categoryOfPayment, TRANSFERS)),
        ),
      )
      .orderBy(asc(payments.day)),
    covered: await db
      .select({ accountId: statements.accountId, firstDay: statements.firstDay, lastDay: statements.lastDay })
      .from(statements)
      .where(eq(statements.kind, "movements")),
  }));
  return {
    payments: found
      .filter(({ id }) => !transfers.has(id))
      .map((payment) => ({ ...payment, accountId: payment.account.id, currency: payment.account.currency })),
    covered,
  };
}

export async function suspiciousPayments(userId: string) {
  const { payments: found, covered } = await paymentsWithoutTransfers(userId);
  const { answered, limits } = await asUser(userId, async (db) => ({
    answered: await db.select().from(paymentChecks),
    limits: await limitsOf(db),
  }));
  const isAnswered = new Set(answered.map(({ paymentId, kind }) => `${paymentId} ${kind}`));
  return suspicious(
    // An employer's repayments come between its salaries and would hide their rhythm.
    found.filter((payment) => !payment.isCompanyExpense || payment.amount.startsWith("-")),
    covered,
    (paymentId, kind) => isAnswered.has(`${paymentId} ${kind}`),
    limits,
  );
}

/** Notes that a payment is in order, for the reasons it stood out. Returns whether there is such a payment. */
export const notePayment = (userId: string, paymentId: string, kinds: Suspicion[]): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [payment] = await db.select({ id: payments.id }).from(payments).where(eq(payments.id, paymentId));
    if (!payment) {
      return false;
    }
    await db
      .insert(paymentChecks)
      .values(kinds.map((kind) => ({ paymentId, kind })))
      .onConflictDoNothing();
    return true;
  });
