import { setTimeout } from "node:timers/promises";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalDb } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { changeAccount } from "@/server/accounts";
import { changesFor } from "@/server/changes";
import { asUser, useDatabase } from "@/server/db/client";
import { suspicionLimits } from "@/server/db/schema";

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
  family = await addSampleFamily(local.db);
}, 60_000);
afterAll(() => local.client.close());

it("lists changes some at a time, without tearing apart what was changed at once", async () => {
  const limits = ["high_by", "high_times", "twice_from"] as const;
  await asUser("beat", (db) => db.insert(suspicionLimits).values(limits.map((name) => ({ name, value: 1 }))));
  for (let i = 0; i < 98; i++) {
    await changeAccount("anna", family.everyday, { name: `Name ${i}` });
    // The clock of the tests' database only has milliseconds, and the same time means changed at once.
    await setTimeout(2);
  }
  const first = await changesFor("anna");
  expect(first.entries).toHaveLength(98);
  expect(first.entries[0]?.changes).toMatchObject([{ before: { name: "Name 96" }, after: { name: "Name 97" } }]);
  expect(first.names.accounts.get(family.everyday)?.name).toBe("Name 97");

  const second = await changesFor("anna", { before: first.older ?? 0 });
  expect(second.entries.map(({ userId, changes }) => [userId, changes.length])).toEqual([["beat", 3]]);
  expect(second.older).toBeNull();

  expect((await changesFor("anna", { person: "beat" })).entries).toHaveLength(1);
  expect((await changesFor("nobody")).entries).toEqual([]);
});
