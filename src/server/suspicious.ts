/** Payments that stand out. Worked out on every visit; stored is only what somebody looked at. Postgres checks access again (`asUser`). */
import "server-only";
import { and, asc, eq, inArray, notInArray, or, isNull } from "drizzle-orm";
import { ACCOUNT_TYPES } from "@/lib/accounts";
import type { Category } from "@/lib/categories";
import { isCash } from "@/lib/flows";
import { suspicious, type Suspicion } from "@/lib/suspicious";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { isCompanyExpense } from "@/server/company-expenses";
import { asUser } from "@/server/db/client";
import {
  accounts,
  banks,
  companyExpenses,
  payeeCategories,
  paymentCategories,
  paymentChecks,
  payments,
  statements,
} from "@/server/db/schema";
import { account } from "@/server/figures";
import { transfersFor } from "@/server/transfers";

const TRANSFERS: Category[] = ["own_transfer", "family_transfer", "card_settlement"];

export async function suspiciousPayments(userId: string) {
  const transfers = await transfersFor(userId);
  const { found, covered, answered } = await asUser(userId, async (db) => ({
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
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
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
    answered: await db.select().from(paymentChecks),
  }));
  const isAnswered = new Set(answered.map(({ paymentId, kind }) => `${paymentId} ${kind}`));
  return suspicious(
    found
      // An employer's repayments come between its salaries and would hide their rhythm.
      .filter((payment) => !transfers.has(payment.id) && !(payment.isCompanyExpense && !payment.amount.startsWith("-")))
      .map((payment) => ({ ...payment, accountId: payment.account.id, currency: payment.account.currency })),
    covered,
    (paymentId, kind) => isAnswered.has(`${paymentId} ${kind}`),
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
