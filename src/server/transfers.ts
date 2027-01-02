/** Transfers between the family's accounts, and so between people. Worked out on every visit, so an import, its undoing or a new category counts at once. */
import "server-only";
import { aliasedTable, and, desc, eq, exists, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { PersonalFlow } from "@/lib/family-balances";
import { findTransfers, MAX_DAYS_APART, oneSided, TRANSFERS } from "@/lib/transfers";
import { accountsFor } from "@/server/accounts";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { asUser, type Db } from "@/server/db/client";
import { accounts, banks, payeeCategories, paymentCategories, payments, statements, users } from "@/server/db/schema";
import { account } from "@/server/figures";

/** Whether a person chose it. */
const isChosenCategory = sql<boolean>`coalesce(${paymentCategories.category}, ${payeeCategories.category}) IS NOT NULL`;

/** Every payment that is one side of a transfer, by its ID, with the other side. */
export async function bothSides(db: Db) {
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
      text: payments.text,
      category: categoryOfPayment,
      isChosen: isChosenCategory,
      statementId: payments.statementId,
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
    .where(hasOtherSide);
  const byId = new Map(found.map((payment) => [payment.id, payment]));
  const transfers = findTransfers(
    found.map((payment) => ({ ...payment, accountId: payment.account.id, currency: payment.account.currency })),
  );
  return new Map(
    [...transfers].flatMap(([id, otherId]) => {
      const [payment, other] = [byId.get(id), byId.get(otherId)];
      return payment && other ? [[id, { payment, other }] as const] : [];
    }),
  );
}

/** For each payment that is one side of a transfer, by its ID: the account and the statement of the other side. */
export const transfersFor = (userId: string) =>
  asUser(
    userId,
    async (db) =>
      new Map(
        [...(await bothSides(db))].map(([id, { other }]) => [
          id,
          { id: other.id, statementId: other.statementId, account: other.account },
        ]),
      ),
  );

/** Transfers that count on one side only, as the statement with the other isn't in Pica yet, the latest first. */
export async function oneSidedTransfers(userId: string) {
  const all = await accountsFor(userId);
  const byId = new Map(all.map((each) => [each.id, each]));
  return asUser(userId, async (db) => {
    const candidates = await db
      .select({
        id: payments.id,
        accountId: statements.accountId,
        currency: accounts.currency,
        day: payments.day,
        amount: payments.amount,
        text: payments.text,
        category: categoryOfPayment,
        isChosen: isChosenCategory,
        statementId: payments.statementId,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .where(and(ne(payments.amount, "0"), or(isNull(categoryOfPayment), inArray(categoryOfPayment, TRANSFERS))))
      .orderBy(desc(payments.day), desc(payments.id));
    return oneSided(candidates, all, await bothSides(db)).flatMap(({ payment, other }) => {
      const account = byId.get(payment.accountId);
      return account ? [{ payment, account, other }] : [];
    });
  });
}

/**
 * The transfers between accounts of different people, the days of those that can't be told, as something is unknown, and
 * from when to when there are statements with payments.
 */
export const transfersBetweenPeople = (userId: string) =>
  asUser(userId, async (db) => {
    const sides = await bothSides(db);
    const named = await db
      .select({ id: payments.id, day: payments.day })
      .from(payments)
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .where(eq(categoryOfPayment, "family_transfer"));
    const transfers = [...sides.values()].filter(({ payment }) => payment.amount.startsWith("-"));
    const [covered] = await db
      .select({
        firstDay: sql<string | null>`min(${statements.firstDay})`,
        lastDay: sql<string | null>`max(${statements.lastDay})`,
      })
      .from(statements)
      .where(eq(statements.kind, "movements"));
    return {
      period: covered?.firstDay && covered.lastDay ? { firstDay: covered.firstDay, lastDay: covered.lastDay } : null,
      flows: transfers.flatMap(({ payment: from, other: to }) =>
        from.holder && to.holder && from.holder.id !== to.holder.id
          ? [
              {
                id: from.id,
                paymentId: from.id,
                kind: "transfer" as const,
                from: from.holder,
                to: to.holder,
                sender: from.holder.name,
                recipient: to.holder.name,
                day: from.day,
                currency: from.account.currency,
                sum: to.amount,
                text: from.text,
                statementId: from.statementId,
                account: from.account,
                toAccount: to.account,
              } satisfies Omit<PersonalFlow, "cents"> & Record<string, unknown>,
            ]
          : [],
      ),
      /** Transfers with an account whose holder is open. */
      withoutHolder: transfers
        .filter(({ payment, other }) => !payment.holder || !other.holder)
        .map(({ payment }) => payment.day),
      /** Payments that are one by their category, but whose other side isn't in Pica. */
      withoutOtherSide: named.filter(({ id }) => !sides.has(id)).map(({ day }) => day),
    };
  });
