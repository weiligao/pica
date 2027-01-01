import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { addSampleFigures } from "../../../scripts/sample-figures";
import { migrateChecked } from "../../../.github/tools/migrate/checked.mjs";

// The migration runs once. When a later one changes these tables and this fails, delete this file.

const MIGRATION = "0029_empty-trial-imports";
const KEPT = [
  "ceremonies",
  "exchange_rates",
  "groups",
  "import_folders",
  "invitations",
  "memberships",
  "passkeys",
  "people",
  "retirement_plans",
];
const ALSO_KEPT = ["rate_limits", "sessions", "users"];

let local: Awaited<ReturnType<typeof createLocalDb>>;
let folder: string;
beforeEach(async () => {
  local = await createLocalDb();
  await addSampleFigures(local.db, await addSampleFamily(local.db));
  await local.client.query("INSERT INTO import_folders (folder) VALUES ('Finanzen')");
  // The same migration once more, after the made-up figures.
  folder = mkdtempSync(path.join(tmpdir(), "drizzle-"));
  cpSync("drizzle", folder, { recursive: true });
  cpSync(`drizzle/${MIGRATION}.sql`, path.join(folder, "again.sql"));
  const file = path.join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(file, "utf8")) as { entries: { idx: number; when: number; tag: string }[] };
  const last = journal.entries.at(-1);
  journal.entries.push({ idx: (last?.idx ?? 0) + 1, when: (last?.when ?? 0) + 1, tag: "again" });
  writeFileSync(file, JSON.stringify(journal));
}, 60_000);
afterEach(async () => {
  rmSync(folder, { recursive: true });
  await local.client.close();
});

const rows = async (query: string) => (await local.client.query<Record<string, unknown>>(query)).rows;

/** How many rows each table has. */
async function counts() {
  const tables = await rows("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1");
  const found: Record<string, unknown> = {};
  for (const { tablename } of tables) {
    found[String(tablename)] = (await rows(`SELECT count(*)::int AS count FROM "${String(tablename)}"`))[0]?.count;
  }
  return found;
}

it("removes what was imported, and nothing else", async () => {
  const before = await counts();
  expect(before).toMatchObject({ accounts: expect.any(Number), import_log: expect.any(Number) });
  expect(before.import_log).not.toBe(0);
  expect(before.users).not.toBe(0);
  expect(before.import_folders).toBe(1);
  expect(before.properties).not.toBe(0);
  await migrateChecked(local.db, folder);
  const kept = [...KEPT, ...ALSO_KEPT];
  expect(await counts()).toEqual(
    Object.fromEntries(Object.entries(before).map(([table, count]) => [table, kept.includes(table) ? count : 0])),
  );
});

it("protects the import log again afterwards", async () => {
  await migrateChecked(local.db, folder);
  await expect(rows("DELETE FROM import_log")).rejects.toThrow("never changed");
  await expect(rows("TRUNCATE import_log")).rejects.toThrow("never changed");
});

it("removes nothing if a bank isn't made up", async () => {
  await rows("INSERT INTO banks (name) VALUES ('Some Bank')");
  const before = await counts();
  // The reason is in the cause: the message has the whole statement.
  await expect(migrateChecked(local.db, folder)).rejects.toMatchObject({
    cause: expect.objectContaining({ message: expect.stringContaining("nothing was removed") }),
  });
  expect(await counts()).toEqual(before);
});
