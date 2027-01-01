import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";

// The migration runs once. When a later one changes these tables and this fails, delete this file.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
}, 60_000);
afterAll(() => local.client.close());

const LABELS = [
  ["Privatkonto 1234 CHF", "Checking account 1234 CHF"],
  ["Kreditkarte 1234 CHF", "Credit card 1234 CHF"],
  ["Kredit 1234 CHF", "Loan 1234 CHF"],
  ["Konto 1234 CHF", "Account 1234 CHF"],
  ["Lebensversicherung CHF", "Life insurance CHF"],
] as const;

const FOLDERS = [
  ["Banken/Musterbank/Privatkonto 1234 CHF/2026", "Banks/Musterbank/Checking account 1234 CHF/2026"],
  ["Banken/Musterbank/Kreditkarte 1 CHF/Dokumente/2026", "Banks/Musterbank/Credit card 1 CHF/Documents/2026"],
  ["Banken/Musterbank/Dokumente/2026", "Banks/Musterbank/Documents/2026"],
  ["Dokumente/Steuern AG/2026", "Documents/Steuern AG/2026"],
  ["Steuern/2026", "Taxes/2026"],
  ["Duplikate", "Duplicates"],
  ["Inbox/Pending", "Inbox/Pending"],
  ["Inbox", "Inbox"],
] as const;

it("gives the folders of accounts and documents that are there English names", async () => {
  const { client } = local;
  await client.query("INSERT INTO banks (name) VALUES ('Musterbank')");
  for (const [label] of LABELS) {
    await client.query(
      `INSERT INTO accounts (bank_id, type, last_digits, currency, file_label)
       SELECT id, 'everyday', '1234', 'CHF', $1 FROM banks`,
      [label],
    );
  }
  for (const [folder] of FOLDERS) {
    await client.query(
      `INSERT INTO documents (onedrive_id, name, folder, status, kind, filed_name, filed_folder)
       VALUES ($1, 'Kontoauszug.pdf', $1, 'filed', 'letter', 'Kontoauszug.pdf', $1)`,
      [folder],
    );
  }
  await client.exec(readFileSync("drizzle/0033_english-folders.sql", "utf8"));
  const labels = await client.query<{ label: string }>("SELECT file_label AS label FROM accounts");
  expect(labels.rows.map(({ label }) => label).sort()).toEqual(LABELS.map(([, label]) => label).sort());
  const documents = await client.query("SELECT onedrive_id, name, folder, filed_folder FROM documents");
  expect(documents.rows).toHaveLength(FOLDERS.length);
  for (const [before, folder] of FOLDERS) {
    expect(documents.rows).toContainEqual({
      onedrive_id: before,
      name: "Kontoauszug.pdf",
      folder,
      filed_folder: folder,
    });
  }
});
