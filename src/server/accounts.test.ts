import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { accountsFor, changeAccount, changesOf, peopleFor } from "./accounts";
import { useDatabase } from "./db/client";
import { accounts, groups, memberships, people, users } from "./db/schema";

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());

/** The sample family, and Dora in a group of her own. */
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, groups, banks CASCADE`);
  family = await addSampleFamily(local.db);
  await local.db.insert(users).values({ id: "dora", name: "Dora", recoveryCodeHash: "none" });
  const [group] = await local.db.insert(groups).values({}).returning();
  await local.db.insert(memberships).values({ userId: "dora", groupId: group?.id ?? "" });
  await local.db.insert(people).values({ userId: "dora" });
});

const idsFor = async (userId: string) => (await accountsFor(userId)).map(({ id }) => id).sort();
const namesFor = async (userId: string) => (await peopleFor(userId)).map(({ name }) => name).sort();
const sorted = (...ids: string[]) => ids.sort();
const accountOf = async (userId: string, id: string) =>
  (await accountsFor(userId)).find((account) => account.id === id);

describe("who sees an account", () => {
  it("shows a user their own and the group's shared ones, and nobody else's private ones", async () => {
    const { joint, annaPrivate, claraShared, beatShared } = family.accounts;
    expect(await idsFor("anna")).toEqual(sorted(joint, annaPrivate, claraShared, beatShared));
    expect(await idsFor("beat")).toEqual(sorted(joint, claraShared, beatShared));
    expect(await idsFor("dora")).toEqual([]);
    expect(await idsFor("nobody")).toEqual([]);
  });

  it("gives no access to a holder, only a name", async () => {
    const { joint, annaPrivate } = family.accounts;
    expect(await changeAccount("anna", joint, { visibility: "private" })).toBe("saved");
    expect(await changeAccount("anna", annaPrivate, { holders: [family.people.beat] })).toBe("saved");
    expect(await idsFor("beat")).toEqual(sorted(family.accounts.claraShared, family.accounts.beatShared));
    expect(await idsFor("anna")).toContain(annaPrivate);
  });

  it("ends for who left the group, on both sides, also for a joint account", async () => {
    await local.db.delete(memberships).where(eq(memberships.userId, "beat"));
    expect(await idsFor("beat")).toEqual([family.accounts.beatShared]);
    expect(await idsFor("anna")).not.toContain(family.accounts.beatShared);
  });

  it("gives the names of the bank, the holders and who manages it", async () => {
    expect(await accountOf("beat", family.accounts.joint)).toMatchObject({
      bank: "Musterbank",
      type: "everyday",
      name: null,
      manager: "Anna",
      canChange: false,
      holders: [{ name: "Anna" }, { name: "Beat" }],
    });
    expect(await accountOf("beat", family.accounts.claraShared)).toMatchObject({
      manager: "Anna",
      canChange: false,
      holders: [{ name: "Clara" }],
    });
  });
});

describe("whom a user can choose as a holder", () => {
  it("is the group and who holds an account they see", async () => {
    expect(await namesFor("anna")).toEqual(["Anna", "Beat", "Clara"]);
    expect(await namesFor("beat")).toEqual(["Anna", "Beat", "Clara"]);
    expect(await namesFor("dora")).toEqual(["Dora"]);
  });

  it("leaves out somebody known only from a private account", async () => {
    const { claraShared } = family.accounts;
    await local.db.update(accounts).set({ visibility: "private" }).where(eq(accounts.id, claraShared));
    expect(await namesFor("beat")).toEqual(["Anna", "Beat"]);
    expect(await namesFor("anna")).toContain("Clara");
  });
});

describe("changing an account", () => {
  it("logs only what changed", async () => {
    const { joint } = family.accounts;
    expect(await changeAccount("anna", joint, { name: "Ferienkasse", type: "everyday" })).toBe("saved");
    expect(await accountOf("beat", joint)).toMatchObject({ name: "Ferienkasse" });
    const log = await changesOf("anna", joint);
    expect(log).toMatchObject([{ by: "Anna", before: { name: null } }]);
    expect(log[0]?.after).toEqual({ name: "Ferienkasse" });
  });

  it("keeps the log to who manages the account, as it can tell what was private", async () => {
    const { annaPrivate } = family.accounts;
    await changeAccount("anna", annaPrivate, { name: "Geschenk für Beat" });
    await changeAccount("anna", annaPrivate, { name: null, visibility: "shared" });
    expect(await idsFor("beat")).toContain(annaPrivate);
    expect(await changesOf("beat", annaPrivate)).toEqual([]);
    expect(await changesOf("anna", annaPrivate)).toHaveLength(2);
  });

  it("logs nothing if nothing changed", async () => {
    const { joint } = family.accounts;
    const { anna, beat } = family.people;
    expect(await changeAccount("anna", joint, { type: "everyday", holders: [beat, anna, anna] })).toBe("saved");
    expect(await changesOf("anna", joint)).toEqual([]);
  });

  it("lets only who manages it change anything, not the group nor a holder", async () => {
    const { joint, claraShared, beatShared } = family.accounts;
    const before = await accountOf("beat", beatShared);
    for (const change of [
      { name: "Neu" },
      { type: "loan" },
      { visibility: "private" },
      { holders: [family.people.anna, family.people.beat] },
    ] as const) {
      expect(await changeAccount("anna", beatShared, { ...change } as Parameters<typeof changeAccount>[2])).toBe(
        "not_allowed",
      );
    }
    expect(await accountOf("beat", beatShared)).toEqual(before);
    expect(await changesOf("beat", beatShared)).toEqual([]);
    expect(await changeAccount("beat", joint, { visibility: "private" })).toBe("not_allowed");
    expect(await changeAccount("anna", claraShared, { visibility: "private" })).toBe("saved");
    expect(await idsFor("beat")).not.toContain(claraShared);
  });

  it("changes the holders, but never to nobody or to somebody the user doesn't know", async () => {
    const { joint } = family.accounts;
    const { anna, beat, clara } = family.people;
    const [dora] = await peopleFor("dora");
    expect(await changeAccount("anna", joint, { holders: [] })).toBe("not_allowed");
    expect(await changeAccount("anna", joint, { holders: [anna, dora?.id ?? ""] })).toBe("not_allowed");
    expect(await changeAccount("anna", joint, { holders: [anna, clara] })).toBe("saved");
    expect((await accountOf("anna", joint))?.holders.map(({ name }) => name)).toEqual(["Anna", "Clara"]);
    expect((await changesOf("anna", joint))[0]).toMatchObject({
      before: { holders: [anna, beat] },
      after: { holders: [anna, clara] },
    });
  });

  it("answers the same for an account that is hidden and one that doesn't exist, and changes nothing", async () => {
    const { joint, annaPrivate } = family.accounts;
    await changeAccount("anna", annaPrivate, { name: "Geheim" });
    const missing = "00000000-0000-4000-8000-000000000000";
    for (const [userId, id] of [
      ["beat", annaPrivate],
      ["dora", annaPrivate],
      ["dora", joint],
      ["beat", missing],
    ] as const) {
      expect(await changeAccount(userId, id, { name: "Neu" })).toBe("not_found");
      expect(await changesOf(userId, id)).toEqual([]);
    }
    expect(await accountOf("anna", annaPrivate)).toMatchObject({ name: "Geheim" });
  });
});
