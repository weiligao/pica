import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { CHANGED_TABLES } from "@/lib/changes";
import { changeAccount } from "@/server/accounts";
import { asUser, rehearseAs, useDatabase, type Db } from "./client";
import {
  accounts,
  changeLog,
  contacts,
  documents,
  forecastAssumptions,
  pdfPasswords,
  properties,
  propertyValues,
  tenancies,
  users,
} from "./schema";

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  family = await addSampleFamily(local.db);
});

const logged = async () =>
  (await local.db.select().from(changeLog).orderBy(changeLog.id)).map(({ id: _id, createdAt: _at, ...rest }) => rest);

describe("the change history", () => {
  it("notes who changed what, and only what is different", async () => {
    await changeAccount("beat", family.everyday, { name: "Haushalt", holder: "beat" });
    await changeAccount("anna", family.everyday, { name: "Haushalt" });
    expect(await logged()).toEqual([
      {
        ...{ userId: "beat", table: "accounts", action: "changed", subject: { id: family.everyday } },
        fields: ["name", "holder_id"],
        before: { name: null, holder_id: "anna" },
        after: { name: "Haushalt", holder_id: "beat" },
      },
    ]);
  });

  it("keeps an amount's digits as they are", async () => {
    await asUser("anna", (db) =>
      db.insert(forecastAssumptions).values({ inflation: "1.50", cash: "1", bonds: "1", shares: "1", other: "1" }),
    );
    expect((await logged())[0]?.after).toMatchObject({ inflation: "1.50", cash: "1.00" });
  });

  it("leaves out what nobody does by hand, what is undone, and what Postgres refuses", async () => {
    const rename = (db: Db) => db.update(accounts).set({ name: "x" });
    await asUser("anna", rename, null);
    await local.db.update(accounts).set({ name: "y" });
    await rehearseAs("anna", rename);
    await asUser("nobody", rename);
    expect(await logged()).toEqual([]);
  });

  it("holds no value that Pica forgets later, and no secret", async () => {
    const id = crypto.randomUUID();
    await asUser("anna", async (db) => {
      const details = { kind: "flat", country: "CH", address: "Musterweg 1" } as const;
      await db.insert(properties).values({ id, name: "Ferienhaus", currency: "CHF", ...details });
      await db.update(properties).set({ name: "Ferienwohnung" });
      await db.insert(propertyValues).values({ propertyId: id, day: "2026-01-01", value: "777", source: "estimate" });
      await db.insert(contacts).values({ propertyId: id, role: "manager", name: "Erika", phone: "555" });
      await db.insert(tenancies).values({ name: "Petra", email: "petra@example.com", firstDay: "2026-01-01" });
      await db.insert(pdfPasswords).values({ label: "Musterbank", secret: "geheim" });
    });
    const all = await logged();
    expect(all).toHaveLength(6);
    expect(all[1]).toMatchObject({ table: "properties", action: "changed", fields: ["name"], before: {}, after: {} });
    expect(JSON.stringify(all)).not.toMatch(/Ferien|Musterweg|777|Erika|555|Petra|petra|Musterbank|geheim/);
  });

  it("has one entry for a deleted property, not one for all that goes with it", async () => {
    const id = crypto.randomUUID();
    await local.db.insert(properties).values({ id, name: "x", kind: "flat", country: "CH", currency: "CHF" });
    await local.db.insert(propertyValues).values({ propertyId: id, day: "2026-01-01", value: "1", source: "estimate" });
    await asUser("anna", (db) => db.delete(properties).where(eq(properties.id, id)));
    expect(await logged()).toMatchObject([{ table: "properties", action: "removed", subject: { id } }]);
  });

  it("can't be written, changed or emptied, and stays when somebody is removed", async () => {
    await changeAccount("beat", family.everyday, { name: "Haushalt" });
    const refused = async (query: string) =>
      asUser("anna", (db) => db.execute(sql.raw(query))).then(
        () => "allowed",
        (error: Error) => error.message,
      );
    for (const query of [
      "INSERT INTO change_log (user_id, table_name, action, subject, fields, before, after) VALUES ('beat', 'accounts', 'changed', '{}', '{}', '{}', '{}')",
      "UPDATE change_log SET user_id = 'anna'",
      "DELETE FROM change_log",
      "TRUNCATE change_log",
    ]) {
      expect(await refused(query)).toContain("42501");
    }
    // Not even as the owner of the tables.
    await expect(local.client.query("DELETE FROM change_log")).rejects.toThrow("never changed");
    await expect(local.client.query("TRUNCATE change_log")).rejects.toThrow("never changed");
    await local.db.delete(users).where(eq(users.id, "beat"));
    expect(await logged()).toMatchObject([{ userId: "beat" }]);
  });

  it("is seen by everybody in the family and nobody else", async () => {
    await changeAccount("beat", family.everyday, { name: "Haushalt" });
    expect(await asUser("anna", (db) => db.$count(changeLog))).toBe(1);
    expect(await asUser("nobody", (db) => db.$count(changeLog))).toBe(0);
  });

  it("notes a document's new status, but not its new name or folder", async () => {
    const file = { onedriveId: "x", name: "a.pdf", folder: "a", status: "filed" } as const;
    await local.db.insert(documents).values(file);
    await asUser("anna", (db) => db.update(documents).set({ name: "b.pdf", folder: "b" }));
    expect(await logged()).toEqual([]);
    await asUser("anna", (db) => db.update(documents).set({ status: "undone" }));
    expect(await logged()).toMatchObject([{ table: "documents", after: { status: "undone" } }]);
  });
});

describe("every table people can change", () => {
  /** With nothing a person decides: what imports and daily jobs add, dry runs, and names kept for other tables. */
  const WITHOUT = [
    ...["account_numbers", "borrowers", "co_owners", "dry_run_files", "dry_runs", "expected_pensions", "holdings"],
    ...["import_log", "instruments", "payment_numbers", "payments", "statements", "terms", "trades"],
  ];
  /** What isn't noted of a table that has a trigger: set by Pica or an import, a secret, or unused. */
  const COLUMNS_WITHOUT = {
    accounts: ["bank_id", "created_at", "currency", "file_label", "last_digits", "user_id", "visibility"],
    absences: ["created_at", "id"],
    amortization_plans: ["id"],
    balance_alerts: ["created_at"],
    banks: ["created_at", "name"],
    documents: [
      ...["created_at", "filed_folder", "filed_name", "fingerprint", "folder", "has_numbers", "kind", "name"],
      ...["onedrive_id", "reason"],
    ],
    extra_repayments: ["id"],
    flags: ["answered_at", "created_at", "id"],
    forecast_assumptions: ["id"],
    import_folders: ["id"],
    payee_properties: ["id"],
    payment_properties: ["id"],
    pdf_passwords: ["created_at", "secret"],
    properties: ["created_at", "currency"],
    property_shares: ["id"],
    property_values: ["id"],
    rents: ["id"],
    tax_residencies: ["id"],
  };

  it("has the trigger", async () => {
    const { rows } = await local.client.query<{ name: string }>(`
      SELECT relname AS name FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
        AND (has_table_privilege('pica_app', oid, 'INSERT, UPDATE, DELETE')
          OR has_any_column_privilege('pica_app', oid, 'INSERT, UPDATE'))`);
    expect(rows.map(({ name }) => name).sort()).toEqual([...CHANGED_TABLES, ...WITHOUT].sort());
    const { rows: triggers } = await local.client.query<{ name: string }>(
      "SELECT tgrelid::regclass::text AS name FROM pg_trigger WHERE tgname = 'log_change'",
    );
    expect(triggers.map(({ name }) => name).sort()).toEqual([...CHANGED_TABLES].sort());
  });

  it("has every column in it, or a reason why not", async () => {
    const { rows } = await local.client.query<{ table: string; columns: string[]; noted: string }>(`
      SELECT tgrelid::regclass::text AS "table", encode(tgargs, 'escape') AS noted,
        ARRAY(SELECT attname::text FROM pg_attribute WHERE attrelid = tgrelid AND attnum > 0 AND NOT attisdropped) AS columns
      FROM pg_trigger WHERE tgname = 'log_change'`);
    const without = rows.flatMap(({ table, columns, noted }) => {
      const names = noted.split(/\\000| /).filter(Boolean);
      expect([table, names.filter((name) => !columns.includes(name))]).toEqual([table, []]);
      const missing = columns.filter((name) => !names.includes(name)).sort();
      return missing.length > 0 ? [[table, missing]] : [];
    });
    expect(Object.fromEntries(without)).toEqual(COLUMNS_WITHOUT);
  });
});
