/** What the family wants to be told about its balances. Everybody sets and answers it; Postgres checks that again (`asUser`). */
import "server-only";
import { asc, eq } from "drizzle-orm";
import { isReached, type AlertSide } from "@/lib/balance-alerts";
import { accountsFor } from "@/server/accounts";
import { asUser } from "@/server/db/client";
import { accounts, balanceAlerts } from "@/server/db/schema";

/** Every alert with its account's latest balance, and whether that is past the limit. Oldest first. */
export async function balanceAlertsFor(userId: string) {
  const byId = new Map((await accountsFor(userId)).map((account) => [account.id, account]));
  const alerts = await asUser(userId, (db) =>
    db.select().from(balanceAlerts).orderBy(asc(balanceAlerts.createdAt), asc(balanceAlerts.id)),
  );
  return alerts.flatMap(({ id, accountId, side, amount, seenDay }) => {
    const account = byId.get(accountId);
    return account ? [{ id, side, amount, account, isReached: isReached({ ...account, side, amount, seenDay }) }] : [];
  });
}

/** Returns whether there is such an account. */
export const addBalanceAlert = (userId: string, accountId: string, side: AlertSide, amount: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    if (!(await db.$count(accounts, eq(accounts.id, accountId)))) {
      return false;
    }
    await db.insert(balanceAlerts).values({ accountId, side, amount });
    return true;
  });

/** Notes that the balance of a day is in order. Returns whether there is such an alert. */
export const noteBalance = (userId: string, id: string, seenDay: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    const noted = await db
      .update(balanceAlerts)
      .set({ seenDay })
      .where(eq(balanceAlerts.id, id))
      .returning({ id: balanceAlerts.id });
    return noted.length > 0;
  });

/** Returns whether there was such an alert. */
export const removeBalanceAlert = (userId: string, id: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    const removed = await db.delete(balanceAlerts).where(eq(balanceAlerts.id, id)).returning({ id: balanceAlerts.id });
    return removed.length > 0;
  });
