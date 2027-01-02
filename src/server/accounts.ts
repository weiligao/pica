/**
 * Accounts, what totals are made of, and the only place that reads and changes them. Everyone who signs in sees and changes every account.
 * Being its holder gives no rights. Postgres checks the same rules again (`asUser`).
 */
import "server-only";
import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { AccountDetails } from "@/lib/accounts";
import { inListOrder } from "@/lib/family";
import { dividedByValue, latestUpTo, sharesOfDebt, split, swissToday, type Owner } from "@/lib/properties";
import type { Held } from "@/lib/spread";
import { asUser, type Db } from "@/server/db/client";
import {
  accounts,
  banks,
  holdingClasses,
  holdings,
  instruments,
  mortgageProperties,
  statements,
  users,
} from "@/server/db/schema";
import { classOfHolding } from "@/server/holdings";
import { allProperties, borrowersByAccount } from "@/server/properties";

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

function allAccounts(db: Db) {
  const latest = latestStatements(db);
  return db
    .select({
      id: accounts.id,
      bankId: accounts.bankId,
      bank: banks.name,
      website: banks.website,
      type: accounts.type,
      lastDigits: accounts.lastDigits,
      currency: accounts.currency,
      name: accounts.name,
      takesCapital: accounts.takesCapital,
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
}
export const accountsFor = async (userId: string) => inListOrder(await asUser(userId, allAccounts), userId);

/**
 * What accounts hold by their latest statement, by class and without what doesn't count. Empty if that statement doesn't
 * say. Accounts that only ever had payments aren't in it: they hold no securities.
 */
async function heldByClass(db: Db) {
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
}

/** Every property as on a day, with its mortgages and whose part of each is how much. */
async function propertiesOn(db: Db, day: string, all: Awaited<ReturnType<typeof allAccounts>>) {
  const borrowers = await borrowersByAccount(db);
  const assigned = Map.groupBy(await db.select().from(mortgageProperties), ({ propertyId }) => propertyId);
  const some = (await allProperties(db)).map(({ values, shares, ...property }) => {
    const ownership = latestUpTo(shares, day, ({ firstDay }) => firstDay)?.shares ?? [];
    /** Null while it is unknown. */
    const value = latestUpTo(values, day, (each) => each.day);
    return {
      ...property,
      values,
      shares,
      ownership,
      value: value && { ...value, parts: split(value.value, ownership) },
      /** Of its mortgages, also those without a statement. */
      mortgageIds: (assigned.get(property.id) ?? []).map(({ accountId }) => accountId),
    };
  });
  return some.map((property) => ({
    ...property,
    mortgages: all.flatMap((account) => {
      const { balance, balanceDay } = account;
      if (!property.mortgageIds.includes(account.id) || balance === null || !balanceDay) {
        return [];
      }
      const borrowed = borrowers.get(account.id) ?? [];
      const worth = some.flatMap(({ id, value, mortgageIds }) =>
        value && mortgageIds.includes(account.id) ? [{ id, value: value.value }] : [],
      );
      /** Of the debt, what belongs to this property. Null while its value is unknown. */
      const part = dividedByValue(balance, worth).find(({ id }) => id === property.id)?.amount ?? null;
      const parts = part === null ? [] : split(part, sharesOfDebt(borrowed, property.ownership));
      return [{ ...account, balance, balanceDay, borrowers: borrowed, part, parts }];
    }),
  }));
}

/** Every property with what belongs to it, in the order they were added. */
export const propertiesFor = (userId: string, day = swissToday()) =>
  asUser(userId, async (db) => propertiesOn(db, day, await allAccounts(db)));

/**
 * All that totals are made of: each account, and each family member's part of a property and its mortgages. A mortgage
 * counts only with the value of a property it is for: without it, totals would be far too low. What belongs to people outside
 * the family is left out.
 */
export const wealthFor = (userId: string, day = swissToday()) =>
  asUser(userId, async (db) => {
    const all = await allAccounts(db);
    const held = await heldByClass(db);
    const valued = (await propertiesOn(db, day, all)).flatMap(({ value, ...rest }) =>
      value ? [{ ...rest, value }] : [],
    );
    const mortgages = valued.flatMap((property) => property.mortgages);
    const divided = new Set(mortgages.map(({ id }) => id));
    return [
      ...all
        .filter(({ id }) => !divided.has(id))
        .map((account) => ({ ...account, held: held.get(account.id), counts: account.type !== "mortgage" })),
      ...valued.flatMap(({ id, name, currency, value }) =>
        value.parts
          .filter(({ owner }) => owner.isFamily)
          .map(({ owner, amount }) => ({
            ...{ id, type: "property" as const, name, currency, holder: holderOf(owner) },
            ...{ balance: amount, balanceDay: value.day, held: undefined, counts: true },
          })),
      ),
      ...mortgages.flatMap(({ parts, part: _part, borrowers: _borrowers, ...account }) =>
        parts
          .filter(({ owner }) => owner.isFamily)
          .map(({ owner, amount }) => ({
            ...{ ...account, holder: holderOf(owner), balance: amount, held: undefined, counts: true },
          })),
      ),
    ];
  });
const holderOf = ({ id, name }: Owner) => (id === null || name === null ? null : { id, name });

export function changeAccount(
  userId: string,
  accountId: string,
  wanted: Partial<AccountDetails & { takesCapital: boolean }>,
): Promise<"saved" | "not_found" | "unknown_holder"> {
  return asUser(userId, async (db) => {
    const { holder, website, ...rest } = wanted;
    if (holder && !(await db.$count(users, eq(users.id, holder)))) {
      return "unknown_holder";
    }
    const [changed] = await db
      .update(accounts)
      // An update needs at least one value, so the type is always there.
      .set({ ...rest, type: rest.type ?? sql`${accounts.type}`, holderId: holder })
      .where(eq(accounts.id, accountId))
      .returning({ bankId: accounts.bankId });
    if (!changed) {
      return "not_found";
    }
    if (website !== undefined) {
      await db.update(banks).set({ website }).where(eq(banks.id, changed.bankId));
    }
    return "saved";
  });
}
