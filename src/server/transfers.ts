/** Transfers between the family's accounts. Worked out on every visit, so an import, its undoing or a new category counts at once. */
import "server-only";
import { aliasedTable, and, eq, exists, ne, sql } from "drizzle-orm";
import { findTransfers, MAX_DAYS_APART } from "@/lib/transfers";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { asUser } from "@/server/db/client";
import { accounts, banks, payeeCategories, paymentCategories, payments, statements } from "@/server/db/schema";
import { account } from "@/server/figures";

/** For each payment that is one side of a transfer, by its ID: the account and the statement of the other side. */
export const transfersFor = (userId: string) =>
  asUser(userId, async (db) => {
    const otherPayments = aliasedTable(payments, "other_payments");
    const otherStatements = aliasedTable(statements, "other_statements");
    // Only those with the same amount the other way, so that not every payment is fetched.
    const hasOtherSide = exists(
      db
        .select({ one: sql`1` })
        .from(otherPayments)
        .innerJoin(otherStatements, eq(otherStatements.id, otherPayments.statementId))
        .where(
          and(
            sql`${otherPayments.amount} = -${payments.amount}`,
            sql`abs(${otherPayments.day} - ${payments.day}) <= ${MAX_DAYS_APART}::int`,
            ne(otherStatements.accountId, statements.accountId),
          ),
        ),
    );
    const found = await db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        category: categoryOfPayment,
        isChosen: sql<boolean>`coalesce(${paymentCategories.category}, ${payeeCategories.category}) IS NOT NULL`,
        statementId: payments.statementId,
        account,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .where(hasOtherSide);
    const byId = new Map(found.map((payment) => [payment.id, payment]));
    const transfers = findTransfers(
      found.map((payment) => ({ ...payment, accountId: payment.account.id, currency: payment.account.currency })),
    );
    return new Map(
      [...transfers].flatMap(([id, otherId]) => {
        const other = byId.get(otherId);
        return other ? [[id, { statementId: other.statementId, account: other.account }] as const] : [];
      }),
    );
  });
