import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { accountsFor, changeAccount, changesOf, peopleFor } from "./accounts";
import { useDatabase } from "./db/client";
import { accountHolders, accounts, groups, memberships, people, users } from "./db/schema";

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

  it("shows a private account to its holders, also one from another user's inbox", async () => {
    const { joint } = family.accounts;
    await local.db.update(accounts).set({ visibility: "private" }).where(eq(accounts.id, joint));
    expect(await idsFor("beat")).toContain(joint);
    await local.db.delete(accountHolders).where(eq(accountHolders.personId, family.people.beat));
    expect(await idsFor("beat")).not.toContain(joint);
  });

  it("keeps a joint account visible to a holder who left the group, and hides the rest", async () => {
    await local.db.delete(memberships).where(eq(memberships.userId, "beat"));
    expect(await idsFor("beat")).toEqual(sorted(family.accounts.joint, family.accounts.beatShared));
    expect(await idsFor("anna")).not.toContain(family.accounts.beatShared);
  });

  it("gives the names of the bank and the holders", async () => {
    expect(await accountOf("beat", family.accounts.joint)).toMatchObject({
      bank: "Musterbank",
      type: "everyday",
      name: null,
      canChange: true,
      holders: [{ name: "Anna" }, { name: "Beat" }],
    });
    expect(await accountOf("beat", family.accounts.claraShared)).toMatchObject({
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
  it("lets a holder change it, and logs only what changed", async () => {
    const { joint } = family.accounts;
    const change = { name: "Ferienkasse", type: "everyday" } as const;
    expect(await changeAccount("beat", joint, change)).toBe("saved");
    expect(await accountOf("anna", joint)).toMatchObject({ name: "Ferienkasse" });
    expect(await changesOf("anna", joint)).toMatchObject([
      { by: "Beat", before: { name: null }, after: { name: "Ferienkasse" } },
    ]);
    expect((await changesOf("anna", joint))[0]?.after).toEqual({ name: "Ferienkasse" });
  });

  it("logs nothing if nothing changed", async () => {
    const { joint } = family.accounts;
    const { anna, beat } = family.people;
    expect(await changeAccount("anna", joint, { type: "everyday", holders: [beat, anna, anna] })).toBe("saved");
    expect(await changesOf("anna", joint)).toEqual([]);
  });

  it("lets only its user and its holders change anything, not the rest of the group", async () => {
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
    expect(await changeAccount("beat", joint, { visibility: "private" })).toBe("saved");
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

  it("lets a holder give up a private account", async () => {
    const { joint } = family.accounts;
    await changeAccount("anna", joint, { visibility: "private" });
    expect(await changeAccount("beat", joint, { name: "Annas", holders: [family.people.anna] })).toBe("saved");
    expect(await idsFor("beat")).not.toContain(joint);
    expect(await accountOf("anna", joint)).toMatchObject({ name: "Annas", holders: [{ name: "Anna" }] });
    expect(await changesOf("anna", joint)).toMatchObject([{ by: "Beat" }, { by: "Anna" }]);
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
