import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { changeAccount } from "@/server/accounts";
import { asUser, useDatabase, type Db } from "./client";
import { accounts, banks, users } from "./schema";

// Postgres's own lock: every query here has no condition at all, as if somebody had forgotten it.

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, banks CASCADE`);
  family = await addSampleFamily(local.db);
});

/** The Postgres error code a step fails with. */
const codeOf = (userId: string, step: (db: Db) => Promise<unknown>) =>
  asUser(userId, step).then(
    () => "allowed",
    (error: Error) => /\((\w+)\)/.exec(error.message)?.[1],
  );
const REFUSED = "42501";

describe("reading without a condition", () => {
  const countAll = (userId: string) =>
    asUser(userId, async (db) => [
      await db.$count(accounts),
      await db.$count(banks),
      (await db.select({ name: users.name }).from(users)).length,
    ]);

  it("shows the family everything, and nothing to a user who doesn't exist, or without a user", async () => {
    expect(await countAll("anna")).toEqual([4, 2, 2]);
    expect(await countAll("beat")).toEqual([4, 2, 2]);
    expect(await countAll("nobody")).toEqual([0, 0, 0]);
    expect(await countAll("")).toEqual([0, 0, 0]);
  });

  it("ends with the transaction, also after an error", async () => {
    await asUser("anna", () => Promise.reject(new Error("stopped"))).catch(() => {});
    // The same connection as before.
    const { rows } = await local.client.query<{ locked: boolean; user: string | null }>(
      `SELECT current_user = 'pica_app' AS locked, current_setting('app.user_id', true) AS "user"`,
    );
    expect(rows[0]?.locked).toBe(false);
    expect(rows[0]?.user ?? "").toBe("");
  });
});

describe("changing without a condition", () => {
  it("leaves accounts alone that somebody else imported", async () => {
    await asUser("beat", (db) => db.update(accounts).set({ name: "Beat war hier" }));
    await asUser("nobody", (db) => db.update(accounts).set({ name: "Beat war hier" }));
    const changed = await local.db.select({ id: accounts.id }).from(accounts).where(eq(accounts.name, "Beat war hier"));
    expect(changed).toEqual([{ id: family.beatPension }]);
  });

  it("refuses to give an account to another user, or to add or delete one", async () => {
    expect(await codeOf("anna", (db) => db.update(accounts).set({ userId: "beat" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(accounts))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.execute(sql`INSERT INTO accounts DEFAULT VALUES`))).toBe(REFUSED);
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
  for (const table of ["passkeys", "sessions", "invitations", "ceremonies", "changes", "people"]) {
    expect(await codeOf("anna", (db) => db.execute(sql`SELECT * FROM ${sql.identifier(table)}`))).toBe(REFUSED);
  }
  expect(await codeOf("anna", (db) => db.select({ code: users.recoveryCodeHash }).from(users))).toBe(REFUSED);
});

it("still works for whoever changes an account through Pica", async () => {
  expect(await changeAccount("anna", family.everyday, { name: "Haushalt", holder: "beat" })).toBe("saved");
  const [account] = await local.db
    .select({ name: accounts.name, holderId: accounts.holderId })
    .from(accounts)
    .where(eq(accounts.id, family.everyday));
  expect(account).toEqual({ name: "Haushalt", holderId: "beat" });
});
