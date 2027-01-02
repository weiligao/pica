import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";

// The migration runs once. When a later one changes these tables and this fails, delete this file.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
}, 60_000);
afterAll(() => local.client.close());

it("gives renminbi its official code, and forgets only the numbers that were hashed with another", async () => {
  const { client } = local;
  await client.query("INSERT INTO banks (name) VALUES ('Musterbank')");
  for (const currency of ["RMB", "CNH", "CNY", "CHF"]) {
    await client.query(
      `WITH account AS (
        INSERT INTO accounts (bank_id, type, last_digits, currency, file_label)
        SELECT id, 'everyday', '1234', $1, $1 FROM banks RETURNING id
      ) INSERT INTO account_numbers (account_id, fingerprint) SELECT id, $1 FROM account`,
      [currency],
    );
  }
  await client.exec(readFileSync("drizzle/0047_official-currency-codes.sql", "utf8"));
  const { rows } = await client.query(
    `SELECT file_label AS before, currency AS after, fingerprint AS number
     FROM accounts LEFT JOIN account_numbers ON account_id = accounts.id ORDER BY file_label`,
  );
  expect(rows).toEqual([
    { before: "CHF", after: "CHF", number: "CHF" },
    { before: "CNH", after: "CNY", number: null },
    { before: "CNY", after: "CNY", number: "CNY" },
    { before: "RMB", after: "CNY", number: null },
  ]);
});
