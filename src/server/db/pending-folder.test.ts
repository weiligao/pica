import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";

// The migration runs once. When a later one changes this table and this fails, delete this file.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
}, 60_000);
afterAll(() => local.client.close());

it("shows files that wait next to the inbox, and leaves the others", async () => {
  const { client } = local;
  for (const folder of ["Inbox/Pending", "Inbox", "Duplicates"]) {
    await client.query(
      "INSERT INTO documents (onedrive_id, name, folder, status, reason) VALUES ($1, 'file.pdf', $1, 'pending', 'scan')",
      [folder],
    );
  }
  await client.exec(readFileSync("drizzle/0037_pending-folder.sql", "utf8"));
  const { rows } = await client.query("SELECT onedrive_id AS before, folder AS after FROM documents ORDER BY folder");
  expect(rows).toEqual([
    { before: "Duplicates", after: "Duplicates" },
    { before: "Inbox", after: "Inbox" },
    { before: "Inbox/Pending", after: "Pending" },
  ]);
});
