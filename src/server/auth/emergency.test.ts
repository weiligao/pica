import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { useDatabase } from "@/server/db/client";
import { invitations, passkeys, sessions, uploads, users } from "@/server/db/schema";
import { createSession } from "./session";
import { invite, userWithRecoveryCode } from "./users";

// The plan is used in a hurry, so what it says to run has to fit the tables as they are now.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
  await addSampleFamily(local.db);
}, 60_000);
afterAll(() => local.client.close());

it("locks everybody out with the emergency plan's query, and gives each person a code that works", async () => {
  const { db, client } = local;
  const query = /```sql\n([^`]+)```/.exec(readFileSync("docs/EMERGENCY.md", "utf8"))?.[1] ?? "";
  const before = await db.select().from(users);
  for (const { id } of before) {
    await createSession(db, id);
    await db.insert(passkeys).values({ id: `key-${id}`, userId: id, publicKey: "made-up", counter: 0 });
  }
  await invite();

  const codes = (await client.exec(query)).flatMap(({ rows }) => rows as { name: string; code: string }[]);

  for (const table of [sessions, passkeys, invitations, uploads]) {
    expect(await db.$count(table)).toBe(0);
  }
  expect(before.length).toBeGreaterThan(1);
  expect(codes.map(({ name }) => name).sort()).toEqual(before.map(({ name }) => name).sort());
  expect(new Set(codes.map(({ code }) => code)).size).toBe(before.length);
  for (const { name, code } of codes) {
    expect(await userWithRecoveryCode(code)).toMatchObject({ name });
    const [user] = await db.select().from(users).where(eq(users.name, name));
    expect(before.find(({ id }) => id === user?.id)?.recoveryCodeHash).not.toBe(user?.recoveryCodeHash);
  }
});
