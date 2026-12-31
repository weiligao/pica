import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { changeAccount } from "@/server/accounts";
import { asUser, useDatabase, type Db } from "./client";
import { accountNumbers, accounts, banks, documents, flags, importLog, payments, statements, users } from "./schema";

// Postgres's own lock: every query here has no condition at all, as if somebody had forgotten it.

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
/** A made-up statement with one of everything that belongs to it. */
async function importAs(userId: string, accountId: string, db: Db = local.db) {
  const documentId = crypto.randomUUID();
  const statementId = crypto.randomUUID();
  const file = { onedriveId: documentId, name: "a.pdf", folder: "Statements", status: "filed" } as const;
  await db.insert(documents).values({ id: documentId, userId, ...file });
  await db.insert(accountNumbers).values({ fingerprint: documentId, accountId });
  const period = { firstDay: "2026-11-01", lastDay: "2026-11-30", opening: "100.00", closing: "95.50" };
  await db.insert(statements).values({ id: statementId, accountId, documentId, ...period });
  await db.insert(payments).values({ statementId, position: 0, day: "2026-11-02", amount: "-4.50", text: "Kiosk" });
  await db.insert(flags).values({ documentId, kind: "new_account" });
  await db.insert(importLog).values({ documentId, event: "filed" });
  return { documentId, statementId };
}
let imported: Record<"anna" | "beat", Awaited<ReturnType<typeof importAs>>>;

beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, banks CASCADE`);
  family = await addSampleFamily(local.db);
  imported = { anna: await importAs("anna", family.everyday), beat: await importAs("beat", family.beatPension) };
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
      await db.$count(accountNumbers),
      await db.$count(documents),
      await db.$count(statements),
      await db.$count(payments),
      await db.$count(flags),
      await db.$count(importLog),
      (await db.select({ name: users.name }).from(users)).length,
    ]);

  it("shows the family everything, and nothing to a user who doesn't exist, or without a user", async () => {
    expect(await countAll("anna")).toEqual([4, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(await countAll("beat")).toEqual([4, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(await countAll("nobody")).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(await countAll("")).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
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

describe("what an import adds", () => {
  it("can be added by who imports, to their own accounts and in their own name", async () => {
    await local.db.delete(documents);
    expect(await codeOf("anna", (db) => importAs("anna", family.everyday, db))).toBe("allowed");
    expect(await codeOf("anna", (db) => importAs("beat", family.everyday, db))).toBe(REFUSED);
    // There is no such user for the document to belong to.
    expect(await codeOf("nobody", (db) => importAs("nobody", family.everyday, db))).toBe("23503");
  });

  it("can't be added to what somebody else imported", async () => {
    const { documentId, statementId } = imported.anna;
    const period = { firstDay: "2026-12-01", lastDay: "2026-12-31", opening: "0", closing: "0" };
    const adding: Record<string, (db: Db) => Promise<unknown>> = {
      number: (db) => db.insert(accountNumbers).values({ fingerprint: "x", accountId: family.everyday }),
      account: (db) =>
        db.insert(statements).values({ accountId: family.everyday, documentId: imported.beat.documentId, ...period }),
      document: (db) => db.insert(statements).values({ accountId: family.beatPension, documentId, ...period }),
      payment: (db) =>
        db.insert(payments).values({ statementId, position: 1, day: "2026-11-03", amount: "1", text: "x" }),
      flag: (db) => db.insert(flags).values({ documentId, kind: "x" }),
      log: (db) => db.insert(importLog).values({ documentId, event: "undone" }),
    };
    for (const [what, step] of Object.entries(adding)) {
      expect([what, await codeOf("beat", step)]).toEqual([what, REFUSED]);
    }
  });

  it("is only changed or taken back by who imported it, and a statement takes its payments along", async () => {
    await asUser("beat", async (db) => {
      await db.update(documents).set({ folder: "Beat" });
      await db.update(flags).set({ answer: "ok", answeredAt: new Date() });
      await db.delete(statements);
    });
    const changed = await local.db.select({ id: documents.id }).from(documents).where(eq(documents.folder, "Beat"));
    expect(changed).toEqual([{ id: imported.beat.documentId }]);
    const answered = await local.db.select({ id: flags.documentId }).from(flags).where(eq(flags.answer, "ok"));
    expect(answered).toEqual([{ id: imported.beat.documentId }]);
    const left = await local.db.select({ id: payments.statementId }).from(payments);
    expect(left).toEqual([{ id: imported.anna.statementId }]);
  });

  it("keeps its figures: they can't be rewritten, not even by who imported them", async () => {
    expect(await codeOf("anna", (db) => db.update(statements).set({ closing: "1000000" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.update(payments).set({ amount: "1" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(payments))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(documents))).toBe(REFUSED);
  });

  it("keeps the import log as it was written, also when a statement is taken back", async () => {
    expect(await codeOf("anna", (db) => db.update(importLog).set({ event: "undone" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(importLog))).toBe(REFUSED);
    await asUser("anna", (db) => db.delete(statements).where(eq(statements.id, imported.anna.statementId)));
    expect(await local.db.$count(importLog)).toBe(2);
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
