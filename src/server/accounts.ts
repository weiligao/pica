/**
 * Accounts, and the only place that reads and changes them. Everyone who signs in sees every account; only the
 * owner changes one. Being its holder gives no rights. Postgres checks the same rules again (`asUser`).
 */
import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { AccountDetails } from "@/lib/accounts";
import { asUser } from "@/server/db/client";
import { accounts, banks, users } from "@/server/db/schema";

const holders = alias(users, "holders");

export const accountsFor = (userId: string) =>
  asUser(userId, (db) =>
    db
      .select({
        id: accounts.id,
        bank: banks.name,
        type: accounts.type,
        lastDigits: accounts.lastDigits,
        currency: accounts.currency,
        name: accounts.name,
        /** Null while nobody has said whose it is. */
        holder: { id: holders.id, name: holders.name },
      })
      .from(accounts)
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .leftJoin(holders, eq(holders.id, accounts.holderId))
      .orderBy(asc(accounts.createdAt), asc(accounts.id)),
  );

/** Only for the owner: for anybody else, Postgres changes nothing. */
export function changeAccount(
  userId: string,
  accountId: string,
  wanted: Partial<AccountDetails>,
): Promise<"saved" | "not_found" | "not_allowed"> {
  return asUser(userId, async (db) => {
    const { holder, ...rest } = wanted;
    if (holder && !(await db.$count(users, eq(users.id, holder)))) {
      return "not_allowed";
    }
    const changed = await db
      .update(accounts)
      // An update needs at least one value, so the type is always there.
      .set({ ...rest, type: rest.type ?? sql`${accounts.type}`, holderId: holder })
      .where(eq(accounts.id, accountId))
      .returning({ id: accounts.id });
    if (changed.length === 0) {
      return (await db.$count(accounts, eq(accounts.id, accountId))) ? "not_allowed" : "not_found";
    }
    return "saved";
  });
}
