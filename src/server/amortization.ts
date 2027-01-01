/** The amortization plans of mortgages and loans, and the single repayments planned. Everybody in the family sees and changes them. */
import "server-only";
import { asc, eq } from "drizzle-orm";
import { isLoan } from "@/lib/accounts";
import type { Extra, Plan } from "@/lib/amortization";
import { asUser, type Db } from "@/server/db/client";
import { accounts, amortizationPlans, extraRepayments } from "@/server/db/schema";

/** Oldest first. */
export const plansOf = (userId: string, accountId: string) =>
  asUser(userId, (db) =>
    db
      .select()
      .from(amortizationPlans)
      .where(eq(amortizationPlans.accountId, accountId))
      .orderBy(asc(amortizationPlans.firstDay)),
  );

/** The single repayments planned. Oldest first. */
export const extrasOf = (userId: string, accountId: string) =>
  asUser(userId, (db) =>
    db.select().from(extraRepayments).where(eq(extraRepayments.accountId, accountId)).orderBy(asc(extraRepayments.day)),
  );

async function isForLoan(db: Db, accountId: string): Promise<boolean> {
  const [account] = await db.select({ type: accounts.type }).from(accounts).where(eq(accounts.id, accountId));
  return account !== undefined && isLoan(account.type);
}

/** Adds a plan, instead of one from the same day. Returns whether there is such a mortgage or loan. */
export const savePlan = (userId: string, accountId: string, plan: Plan): Promise<boolean> =>
  asUser(userId, async (db) => {
    if (!(await isForLoan(db, accountId))) {
      return false;
    }
    const { firstDay, ...rest } = plan;
    await db
      .insert(amortizationPlans)
      .values({ accountId, firstDay, ...rest })
      .onConflictDoUpdate({ target: [amortizationPlans.accountId, amortizationPlans.firstDay], set: rest });
    return true;
  });

/** Returns whether there was such a plan. */
export const removePlan = (userId: string, id: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(amortizationPlans)
      .where(eq(amortizationPlans.id, id))
      .returning({ id: amortizationPlans.id });
    return removed.length > 0;
  });

/** Adds a single repayment, instead of one on the same day. Returns whether there is such a mortgage or loan. */
export const saveExtra = (userId: string, accountId: string, { day, amount }: Extra): Promise<boolean> =>
  asUser(userId, async (db) => {
    if (!(await isForLoan(db, accountId))) {
      return false;
    }
    await db
      .insert(extraRepayments)
      .values({ accountId, day, amount })
      .onConflictDoUpdate({ target: [extraRepayments.accountId, extraRepayments.day], set: { amount } });
    return true;
  });

/** Returns whether there was such a repayment. */
export const removeExtra = (userId: string, id: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(extraRepayments)
      .where(eq(extraRepayments.id, id))
      .returning({ id: extraRepayments.id });
    return removed.length > 0;
  });
