/**
 * Accounts, and the only place that reads and changes them. Everyone who signs in sees and changes every account.
 * Being its holder gives no rights. Postgres checks the same rules again (`asUser`).
 */
import "server-only";
import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { AccountDetails } from "@/lib/accounts";
import type { Held } from "@/lib/spread";
import { asUser, type Db } from "@/server/db/client";
import { accounts, banks, holdingClasses, holdings, instruments, statements, users } from "@/server/db/schema";
import { classOfHolding } from "@/server/holdings";

const holders = alias(users, "holders");

/** Each account's latest statement, whose closing balance is the account's. */
const latestStatements = (db: Db) =>
  db
    .selectDistinctOn([statements.accountId], {
      accountId: statements.accountId,
      statementId: statements.id,
      closing: statements.closing,
      lastDay: statements.lastDay,
    })
    .from(statements)
    .orderBy(statements.accountId, desc(statements.lastDay), desc(statements.firstDay))
    .as("latest");

export const accountsFor = (userId: string) =>
  asUser(userId, (db) => {
    const latest = latestStatements(db);
    return db
      .select({
        id: accounts.id,
        bank: banks.name,
        type: accounts.type,
        lastDigits: accounts.lastDigits,
        currency: accounts.currency,
        name: accounts.name,
        /** Null while nobody has said whose it is. */
        holder: { id: holders.id, name: holders.name },
        /** Null without a statement. */
        balance: latest.closing,
        balanceDay: latest.lastDay,
      })
      .from(accounts)
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .leftJoin(holders, eq(holders.id, accounts.holderId))
      .leftJoin(latest, eq(latest.accountId, accounts.id))
      .orderBy(asc(accounts.createdAt), asc(accounts.id));
  });

/**
 * What accounts hold by their latest statement, by class and without what doesn't count. Empty if that statement doesn't
 * say. Accounts that only ever had payments aren't in it: they hold no securities.
 */
export const heldByClass = (userId: string) =>
  asUser(userId, async (db) => {
    const all = await db
      .selectDistinct({ accountId: statements.accountId })
      .from(statements)
      .where(ne(statements.kind, "movements"));
    const latest = latestStatements(db);
    const held = await db
      .select({
        accountId: latest.accountId,
        class: classOfHolding,
        value: sql<string>`sum(${holdings.value})`,
      })
      .from(latest)
      .innerJoin(holdings, and(eq(holdings.statementId, latest.statementId), isNull(holdings.ownAccount)))
      .leftJoin(holdingClasses, eq(holdingClasses.isin, holdings.isin))
      .leftJoin(instruments, eq(instruments.isin, holdings.isin))
      .groupBy(latest.accountId, classOfHolding);
    const byAccount = new Map(all.map(({ accountId }) => [accountId, [] as Held]));
    for (const { accountId, ...rest } of held) {
      byAccount.get(accountId)?.push(rest);
    }
    return byAccount;
  });

export function changeAccount(
  userId: string,
  accountId: string,
  wanted: Partial<AccountDetails>,
): Promise<"saved" | "not_found" | "unknown_holder"> {
  return asUser(userId, async (db) => {
    const { holder, ...rest } = wanted;
    if (holder && !(await db.$count(users, eq(users.id, holder)))) {
      return "unknown_holder";
    }
    const changed = await db
      .update(accounts)
      // An update needs at least one value, so the type is always there.
      .set({ ...rest, type: rest.type ?? sql`${accounts.type}`, holderId: holder })
      .where(eq(accounts.id, accountId))
      .returning({ id: accounts.id });
    return changed.length > 0 ? "saved" : "not_found";
  });
}
