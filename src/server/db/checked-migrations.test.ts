import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { addSampleFigures } from "../../../scripts/sample-figures";
import { migrateChecked, UndeclaredChange } from "../../../.github/tools/migrate/checked.mjs";

// What release.yml does to the family's database, on the made-up family with one more migration.

let local: Awaited<ReturnType<typeof createLocalDb>>;
let folder: string;
beforeEach(async () => {
  folder = mkdtempSync(path.join(tmpdir(), "drizzle-"));
  cpSync("drizzle", folder, { recursive: true });
  local = await createLocalDb();
  await addSampleFigures(local.db, await addSampleFamily(local.db));
}, 60_000);
afterEach(async () => {
  rmSync(folder, { recursive: true });
  await local.client.close();
});

interface Journal {
  entries: { idx: number; when: number; tag: string }[];
}

/** Adds migrations after the real ones, each with one statement per ";", and applies them. */
async function apply(...migrations: string[]) {
  const file = path.join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(file, "utf8")) as Journal;
  for (const statements of migrations) {
    const last = journal.entries.at(-1);
    const idx = (last?.idx ?? 0) + 1;
    journal.entries.push({ idx, when: (last?.when ?? 0) + 1, tag: `${idx}_test` });
    writeFileSync(path.join(folder, `${idx}_test.sql`), statements.replaceAll(";", "--> statement-breakpoint\n"));
  }
  writeFileSync(file, JSON.stringify(journal));
  return migrateChecked(local.db, folder);
}

const rows = async (query: string) => (await local.client.query(query)).rows;
const payments = () => rows("SELECT * FROM payments ORDER BY id");

describe("a migration of a database with data", () => {
  it("is applied once if the rows stay as they were", async () => {
    const before = await payments();
    const added = "ALTER TABLE payments ADD COLUMN note text DEFAULT 'x'; CREATE TABLE notes (id int)";
    expect(await apply(added, "INSERT INTO notes VALUES (1)")).toBe(2);
    expect(await payments()).toEqual(before.map((row) => ({ ...(row as object), note: "x" })));
    expect(await apply()).toBe(0);
  });

  it.each([
    ["payments", "UPDATE payments SET amount = amount + 0.01 WHERE position = 0"],
    // Also what goes with them.
    ["company_expenses, payments", "DELETE FROM payments WHERE position = 0"],
    [
      "payments",
      "INSERT INTO payments SELECT gen_random_uuid(), statement_id, 99, day, amount, text FROM payments LIMIT 1",
    ],
    // Every value is still there, but not in its row.
    [
      "payments",
      "UPDATE payments SET text = (SELECT text FROM payments AS other WHERE other.statement_id = payments.statement_id AND other.position = 1 - payments.position) WHERE position < 2 AND statement_id IN (SELECT statement_id FROM payments WHERE position = 1)",
    ],
    ["payments.text", "ALTER TABLE payments DROP COLUMN text"],
    ["absences", "DROP TABLE absences"],
    ["absences", "ALTER TABLE absences RENAME TO gaps"],
  ])("is undone as a whole if it changes %s without saying so: %s", async (named, statements) => {
    const before = await payments();
    const error = await apply("ALTER TABLE payments ADD COLUMN note text", statements).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UndeclaredChange);
    expect((error as Error).message).toBe(named);
    expect(await payments()).toEqual(before);
    // Undone, so it would be tried again.
    expect(await rows("SELECT to_regclass('absences')::text AS name")).toEqual([{ name: "absences" }]);
    await expect(migrateChecked(local.db, folder)).rejects.toThrow(UndeclaredChange);
  });

  it("may change what it says, and nothing else", async () => {
    const shout = "UPDATE payments SET text = upper(text)";
    expect(await apply(`-- Changes: absences, payments.text\n${shout}; DELETE FROM absences`)).toBe(1);
    await expect(apply(`-- Changes: payments.text\n${shout}; UPDATE payments SET amount = 0`)).rejects.toThrow(
      /^payments$/,
    );
  });

  it("isn't excused by what an earlier migration said", async () => {
    await apply("-- Changes: company_expenses, payments\nDELETE FROM payments WHERE position = 0");
    await expect(apply("DELETE FROM payments")).rejects.toThrow(/^company_expenses, payments$/);
  });

  it("leaves nothing behind if it fails", async () => {
    await expect(apply("CREATE TABLE half (id int)", "SELECT 1/0")).rejects.toThrow();
    expect(await rows("SELECT to_regclass('half') AS name")).toEqual([{ name: null }]);
  });
});
