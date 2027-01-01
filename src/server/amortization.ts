/** The amortization plans of mortgages and loans. Everybody in the family sees and changes them. */
import "server-only";
import { asc, eq } from "drizzle-orm";
import { isLoan } from "@/lib/accounts";
import type { Plan } from "@/lib/amortization";
import { asUser } from "@/server/db/client";
import { accounts, amortizationPlans } from "@/server/db/schema";

/** Oldest first. */
export const plansOf = (userId: string, accountId: string) =>
  asUser(userId, (db) =>
    db
      .select()
      .from(amortizationPlans)
      .where(eq(amortizationPlans.accountId, accountId))
      .orderBy(asc(amortizationPlans.firstDay)),
  );

/** Adds a plan, instead of one from the same day. Returns whether there is such a mortgage or loan. */
export const savePlan = (userId: string, accountId: string, plan: Plan): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [account] = await db.select({ type: accounts.type }).from(accounts).where(eq(accounts.id, accountId));
    if (!account || !isLoan(account.type)) {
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
