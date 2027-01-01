import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { accountsFor, changeAccount } from "./accounts";
import { useDatabase } from "./db/client";
import { documents, statements, users } from "./db/schema";

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, banks, statements CASCADE`);
  family = await addSampleFamily(local.db);
});

const accountOf = async (userId: string, id: string) =>
  (await accountsFor(userId)).find((account) => account.id === id);

describe("accounts", () => {
  it("are all shown to everyone who signs in, and to nobody else", async () => {
    const all = Object.values(family).sort();
    for (const userId of ["anna", "beat"]) {
      expect((await accountsFor(userId)).map(({ id }) => id).sort()).toEqual(all);
    }
    expect(await accountsFor("nobody")).toEqual([]);
  });

  it("come with the names of the bank and the holder", async () => {
    expect(await accountOf("beat", family.beatSavings)).toMatchObject({
      bank: "Beispielbank",
      type: "savings",
      name: null,
      holder: { id: "beat", name: "Beat" },
    });
    expect(await accountOf("anna", family.open)).toMatchObject({ holder: null });
  });

  it("stay when their holder is deleted, with the holder open again", async () => {
    await local.db.delete(users).where(eq(users.id, "beat"));
    expect((await accountOf("anna", family.beatSavings))?.holder).toBeNull();
  });
});

describe("changing an account", () => {
  it("changes only what is given", async () => {
    const before = await accountOf("anna", family.everyday);
    expect(await changeAccount("anna", family.everyday, { name: "Haushalt" })).toBe("saved");
    expect(await accountOf("anna", family.everyday)).toEqual({ ...before, name: "Haushalt" });
    expect(await changeAccount("anna", family.everyday, { name: null })).toBe("saved");
    expect(await changeAccount("anna", family.everyday, {})).toBe("saved");
    expect(await accountOf("anna", family.everyday)).toEqual(before);
  });

  it("sets the holder and opens it again, but never to somebody unknown", async () => {
    expect(await changeAccount("anna", family.open, { holder: "nobody" })).toBe("unknown_holder");
    expect(await changeAccount("anna", family.open, { holder: "beat" })).toBe("saved");
    expect((await accountOf("anna", family.open))?.holder?.name).toBe("Beat");
    expect(await changeAccount("anna", family.open, { holder: null })).toBe("saved");
    expect((await accountOf("anna", family.open))?.holder).toBeNull();
  });

  it("sets the website of its bank, so for all accounts there and no others", async () => {
    const website = "https://login.musterbank.example/";
    expect(await changeAccount("beat", family.everyday, { website })).toBe("saved");
    expect((await accountOf("anna", family.open))?.website).toBe(website);
    expect((await accountOf("anna", family.beatSavings))?.website).toBeNull();
    expect(await changeAccount("anna", family.open, { website: null })).toBe("saved");
    expect((await accountOf("anna", family.everyday))?.website).toBeNull();
  });

  it("is for everybody in the family, whoever holds the account", async () => {
    expect(await changeAccount("beat", family.everyday, { name: "Neu" })).toBe("saved");
    expect((await accountOf("anna", family.everyday))?.name).toBe("Neu");
  });

  it("finds no account for a stranger, or one that doesn't exist", async () => {
    expect(await changeAccount("nobody", family.everyday, { name: "Neu" })).toBe("not_found");
    expect(await changeAccount("anna", crypto.randomUUID(), { name: "Neu" })).toBe("not_found");
  });
});

it("have the balance of their latest statement, whatever was imported last", async () => {
  const add = async (lastDay: string, closing: string) => {
    const documentId = crypto.randomUUID();
    const document = { id: documentId, onedriveId: documentId, name: "a.pdf", folder: "x", status: "filed" } as const;
    await local.db.insert(documents).values(document);
    const firstDay = `${lastDay.slice(0, 7)}-01`;
    await local.db
      .insert(statements)
      .values({ accountId: family.everyday, documentId, firstDay, lastDay, opening: "0.00", closing });
  };
  await add("2026-11-30", "95.50");
  await add("2026-10-31", "100.00");
  expect(await accountOf("beat", family.everyday)).toMatchObject({ balance: "95.50", balanceDay: "2026-11-30" });
  expect(await accountOf("beat", family.open)).toMatchObject({ balance: null, balanceDay: null });
});
