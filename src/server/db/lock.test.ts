import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { accountsFor, changeAccount, peopleFor } from "@/server/accounts";
import { asUser, useDatabase, type Db } from "./client";
import { accountHolders, accounts, banks, changes, groups, memberships, people, users } from "./schema";

// Postgres's own lock: every query here has no condition at all, as if somebody had forgotten it.

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());

/** The sample family with a change to each account, and Dora in a group of her own with an account at a third bank. */
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, groups, banks CASCADE`);
  family = await addSampleFamily(local.db);
  for (const id of Object.values(family.accounts)) {
    await local.db.insert(changes).values({ accountId: id, userId: "anna", before: {}, after: {} });
  }
  await local.db.insert(users).values({ id: "dora", name: "Dora", recoveryCodeHash: "none" });
  const [group] = await local.db.insert(groups).values({}).returning();
  const [bank] = await local.db.insert(banks).values({ name: "Dorfbank" }).returning();
  await local.db.insert(memberships).values({ userId: "dora", groupId: group?.id ?? "" });
  await local.db.insert(people).values({ userId: "dora" });
  await local.db.insert(accounts).values({
    userId: "dora",
    bankId: bank?.id ?? "",
    type: "card",
    lastDigits: "9999",
    currency: "CHF",
    visibility: "shared",
  });
});

/** The Postgres error code a step fails with. */
const codeOf = (userId: string, step: (db: Db) => Promise<unknown>) =>
  asUser(userId, step).then(
    () => "allowed",
    (error: Error) => /\((\w+)\)/.exec(error.message)?.[1],
  );
const REFUSED = "42501";

describe("reading without a condition", () => {
  it.each(["anna", "beat", "dora"])("shows %s exactly the accounts and people Pica does", async (userId) => {
    const ids = (rows: { id: string }[]) => rows.map(({ id }) => id).sort();
    const visible = ids(await accountsFor(userId));
    expect(visible.length).toBeGreaterThan(0);
    const all = await asUser(userId, async (db) => ({
      accounts: await db.select({ id: accounts.id }).from(accounts),
      people: await db.select({ id: people.id }).from(people),
      holders: await db.selectDistinct({ id: accountHolders.accountId }).from(accountHolders),
      changes: await db.select({ id: changes.accountId }).from(changes),
    }));
    expect(ids(all.accounts)).toEqual(visible);
    expect(ids(all.people)).toEqual(ids(await peopleFor(userId)));
    for (const { id } of all.holders) {
      expect(visible).toContain(id);
    }
    const managed = (await accountsFor(userId)).filter(({ canChange }) => canChange);
    for (const { id } of all.changes) {
      expect(managed.map((account) => account.id)).toContain(id);
    }
  });

  it("shows no names of banks, users or groups from outside", async () => {
    const seen = await asUser("dora", async (db) => ({
      banks: await db.select({ name: banks.name }).from(banks),
      users: await db.select({ name: users.name }).from(users),
      memberships: await db.select({ userId: memberships.userId }).from(memberships),
    }));
    expect(seen).toEqual({
      banks: [{ name: "Dorfbank" }],
      users: [{ name: "Dora" }],
      memberships: [{ userId: "dora" }],
    });
  });

  it("shows nothing to a user who doesn't exist, or without a user", async () => {
    for (const userId of ["nobody", ""]) {
      expect(await asUser(userId, (db) => db.select({ id: accounts.id }).from(accounts))).toEqual([]);
    }
  });

  it("ends with the transaction, also after an error", async () => {
    await asUser("dora", () => Promise.reject(new Error("stopped"))).catch(() => {});
    // The same connection as before.
    const { rows } = await local.client.query<{ locked: boolean; user: string | null }>(
      `SELECT current_user = 'pica_app' AS locked, current_setting('app.user_id', true) AS "user"`,
    );
    expect(rows[0]?.locked).toBe(false);
    expect(rows[0]?.user ?? "").toBe("");
  });
});

describe("changing without a condition", () => {
  it("leaves accounts alone that the user doesn't manage, also visible ones", async () => {
    await asUser("beat", (db) => db.update(accounts).set({ name: "Beat war hier" }));
    await asUser("beat", (db) => db.delete(accountHolders));
    const changed = await local.db.select({ id: accounts.id }).from(accounts).where(eq(accounts.name, "Beat war hier"));
    expect(changed).toEqual([{ id: family.accounts.beatShared }]);
    expect(await local.db.$count(accountHolders)).toBe(4);
  });

  it("refuses holders and log entries for others' accounts, unknown holders, and entries in another name", async () => {
    const { annaPrivate, joint, claraShared, beatShared } = family.accounts;
    const { beat } = family.people;
    const [dora] = await peopleFor("dora");
    const hold = (accountId: string, personId: string) => (db: Db) =>
      db.insert(accountHolders).values({ accountId, personId });
    expect(await codeOf("beat", hold(annaPrivate, beat))).toBe(REFUSED);
    expect(await codeOf("beat", hold(claraShared, beat))).toBe(REFUSED);
    expect(await codeOf("anna", hold(joint, dora?.id ?? ""))).toBe(REFUSED);
    const log = (accountId: string, userId: string) => (db: Db) =>
      db.insert(changes).values({ accountId, userId, before: {}, after: {} });
    expect(await codeOf("beat", log(beatShared, "beat"))).toBe("allowed");
    expect(await codeOf("beat", log(beatShared, "anna"))).toBe(REFUSED);
    expect(await codeOf("beat", log(joint, "beat"))).toBe(REFUSED);
  });

  it("refuses to give an account to another user, and to rewrite the log", async () => {
    expect(await codeOf("anna", (db) => db.update(accounts).set({ userId: "beat" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(changes))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.update(changes).set({ after: {} }))).toBe(REFUSED);
  });
});

it("gives no access to a table without a policy, or to what signs people in", async () => {
  // A new table fails here if it is opened to pica_app without a policy.
  const { rows } = await local.client.query<{ name: string }>(`
    SELECT relname AS name FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity
      AND (has_table_privilege('pica_app', oid, 'SELECT, INSERT, UPDATE, DELETE')
        OR has_any_column_privilege('pica_app', oid, 'SELECT, INSERT, UPDATE'))`);
  expect(rows).toEqual([]);
  for (const table of ["passkeys", "sessions", "invitations", "ceremonies"]) {
    expect(await codeOf("anna", (db) => db.execute(sql`SELECT * FROM ${sql.identifier(table)}`))).toBe(REFUSED);
  }
  expect(await codeOf("anna", (db) => db.select({ code: users.recoveryCodeHash }).from(users))).toBe(REFUSED);
});

it("still works for whoever changes an account through Pica", async () => {
  const { joint } = family.accounts;
  expect(await changeAccount("anna", joint, { name: "Ferienkasse" })).toBe("saved");
  const [account] = await local.db.select({ name: accounts.name }).from(accounts).where(eq(accounts.id, joint));
  expect(account?.name).toBe("Ferienkasse");
});
