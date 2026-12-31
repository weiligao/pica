import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { accountsFor, changeAccount } from "./accounts";
import { useDatabase } from "./db/client";
import { users } from "./db/schema";

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, banks CASCADE`);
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

  it("come with the names of the bank, the holder and who imported them", async () => {
    expect(await accountOf("beat", family.beatSavings)).toMatchObject({
      bank: "Beispielbank",
      type: "savings",
      name: null,
      holder: { id: "beat", name: "Beat" },
      importedBy: "Anna",
      canChange: false,
    });
    expect(await accountOf("anna", family.open)).toMatchObject({ holder: null, canChange: true });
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
    expect(await changeAccount("anna", family.open, { holder: "nobody" })).toBe("not_allowed");
    expect(await changeAccount("anna", family.open, { holder: "beat" })).toBe("saved");
    expect((await accountOf("anna", family.open))?.holder?.name).toBe("Beat");
    expect(await changeAccount("anna", family.open, { holder: null })).toBe("saved");
    expect((await accountOf("anna", family.open))?.holder).toBeNull();
  });

  it("is only for who imported it, not for its holder", async () => {
    expect(await changeAccount("beat", family.beatSavings, { name: "Neu" })).toBe("not_allowed");
    expect(await changeAccount("anna", family.beatPension, { holder: "anna" })).toBe("not_allowed");
    expect((await accountOf("anna", family.beatPension))?.holder?.name).toBe("Beat");
    expect(await changeAccount("beat", family.beatPension, { name: "Neu" })).toBe("saved");
  });

  it("finds no account for a stranger, or one that doesn't exist", async () => {
    expect(await changeAccount("nobody", family.everyday, { name: "Neu" })).toBe("not_found");
    expect(await changeAccount("anna", crypto.randomUUID(), { name: "Neu" })).toBe("not_found");
  });
});
