/**
 * Accounts, and the only place that decides who sees which: everything about an account, such as its balances, is read
 * through `visibleTo`. The user an account came from and its holders always see it, the rest of the group only while it
 * is shared. Nobody is told that there is an account they can't see.
 *
 * Postgres checks the same rules again (`asUser`), so a query here that forgets them shows too little, not too much.
 */
import "server-only";
import { and, asc, desc, eq, inArray, notInArray, or, sql } from "drizzle-orm";
import type { AccountDetails } from "@/lib/accounts";
import { asUser, type Db } from "@/server/db/client";
import { accountHolders, accounts, banks, changes, memberships, people, users } from "@/server/db/schema";

/** Everyone who signs in is also a person accounts can belong to. */
export async function addPersonOf(db: Db, userId: string): Promise<void> {
  await db.insert(people).values({ userId });
}

/** Who shares a group with this user, themselves included. */
function matesOf(db: Db, userId: string) {
  const groups = db.select({ id: memberships.groupId }).from(memberships).where(eq(memberships.userId, userId));
  return db.select({ id: memberships.userId }).from(memberships).where(inArray(memberships.groupId, groups));
}

/** Accounts that came from this user or that they hold. */
function belongsTo(db: Db, userId: string) {
  const held = db
    .select({ id: accountHolders.accountId })
    .from(accountHolders)
    .innerJoin(people, eq(people.id, accountHolders.personId))
    .where(eq(people.userId, userId));
  return or(eq(accounts.userId, userId), inArray(accounts.id, held));
}

const visibleTo = (db: Db, userId: string) =>
  or(belongsTo(db, userId), and(eq(accounts.visibility, "shared"), inArray(accounts.userId, matesOf(db, userId))));

const nameOfPerson = sql<string>`coalesce(${users.name}, ${people.name})`;

const holdersOf = (db: Db, accountIds: string[]) =>
  db
    .select({ accountId: accountHolders.accountId, id: people.id, name: nameOfPerson })
    .from(accountHolders)
    .innerJoin(people, eq(people.id, accountHolders.personId))
    .leftJoin(users, eq(users.id, people.userId))
    .where(inArray(accountHolders.accountId, accountIds))
    .orderBy(asc(nameOfPerson), asc(people.id));

/** Every account this user may see. */
export function accountsFor(userId: string) {
  return asUser(userId, async (db) => {
    const found = await db
      .select({
        id: accounts.id,
        bank: banks.name,
        type: accounts.type,
        lastDigits: accounts.lastDigits,
        currency: accounts.currency,
        visibility: accounts.visibility,
        name: accounts.name,
        /** Whether this user may switch between shared and private. */
        canSwitch: sql<boolean>`${belongsTo(db, userId)}`,
      })
      .from(accounts)
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .where(visibleTo(db, userId))
      .orderBy(asc(accounts.createdAt), asc(accounts.id));
    const holders = await holdersOf(
      db,
      found.map(({ id }) => id),
    );
    return found.map((account) => ({
      ...account,
      holders: holders.filter(({ accountId }) => accountId === account.id).map(({ id, name }) => ({ id, name })),
    }));
  });
}

const visiblePeople = (db: Db, userId: string) => {
  const holders = db
    .select({ id: accountHolders.personId })
    .from(accountHolders)
    .innerJoin(accounts, eq(accounts.id, accountHolders.accountId))
    .where(visibleTo(db, userId));
  return db
    .select({
      id: people.id,
      name: nameOfPerson,
      signsIn: sql<boolean>`${people.userId} IS NOT NULL`,
      isSelf: sql<boolean>`coalesce(${people.userId} = ${userId}, false)`,
    })
    .from(people)
    .leftJoin(users, eq(users.id, people.userId))
    .where(or(inArray(people.userId, matesOf(db, userId)), eq(people.addedBy, userId), inArray(people.id, holders)))
    .orderBy(asc(nameOfPerson), asc(people.id));
};

/**
 * Whom this user can choose as a holder: their group, people they added, and holders of accounts they see. Somebody
 * another user added for a private account isn't among them, as that would give the account away.
 */
export const peopleFor = (userId: string) => asUser(userId, (db) => visiblePeople(db, userId));

const isSameSet = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/**
 * Changes an account and notes it in the change log. Whoever sees an account may change it, but only the user it came
 * from and its holders may switch between shared and private: others could hide it from themselves by accident.
 */
export function changeAccount(
  userId: string,
  accountId: string,
  wanted: Partial<AccountDetails>,
): Promise<"saved" | "not_found" | "not_allowed"> {
  return asUser(userId, async (db) => {
    // Locked, so that the log has what was really there before.
    const [account] = await db
      .select({
        name: accounts.name,
        type: accounts.type,
        visibility: accounts.visibility,
        canSwitch: sql<boolean>`${belongsTo(db, userId)}`,
      })
      .from(accounts)
      .where(and(eq(accounts.id, accountId), visibleTo(db, userId)))
      .for("update");
    if (!account) {
      return "not_found";
    }
    const { canSwitch, ...details } = account;
    const current: AccountDetails = { ...details, holders: (await holdersOf(db, [accountId])).map(({ id }) => id) };
    const next: AccountDetails = { ...current, ...wanted };
    next.holders = [...new Set(next.holders)];

    const keys = (["name", "type", "visibility", "holders"] as const).filter((key) =>
      key === "holders" ? !isSameSet(current.holders, next.holders) : current[key] !== next[key],
    );
    if (keys.includes("visibility") && !canSwitch) {
      return "not_allowed";
    }
    if (keys.includes("holders")) {
      const known = (await visiblePeople(db, userId)).map(({ id }) => id);
      if (next.holders.length === 0 || next.holders.some((id) => !known.includes(id))) {
        return "not_allowed";
      }
    }
    if (keys.length > 0) {
      const { name, type, visibility } = next;
      await db.update(accounts).set({ name, type, visibility }).where(eq(accounts.id, accountId));
      const only = (all: AccountDetails) => Object.fromEntries(keys.map((key) => [key, all[key]]));
      await db.insert(changes).values({ accountId, userId, before: only(current), after: only(next) });
    }
    if (keys.includes("holders")) {
      await db
        .insert(accountHolders)
        .values(next.holders.map((personId) => ({ accountId, personId })))
        .onConflictDoNothing();
      // Last, as a user who gives up a private account can't do anything with it from then on.
      await db
        .delete(accountHolders)
        .where(and(eq(accountHolders.accountId, accountId), notInArray(accountHolders.personId, next.holders)));
    }
    return "saved";
  });
}

/** What was changed about an account, newest first; nothing if this user can't see it. */
export const changesOf = (userId: string, accountId: string) =>
  asUser(userId, (db) =>
    db
      .select({
        id: changes.id,
        by: users.name,
        at: changes.createdAt,
        before: changes.before,
        after: changes.after,
      })
      .from(changes)
      .innerJoin(accounts, eq(accounts.id, changes.accountId))
      .leftJoin(users, eq(users.id, changes.userId))
      .where(and(eq(changes.accountId, accountId), visibleTo(db, userId)))
      .orderBy(desc(changes.createdAt), desc(changes.id)),
  );
