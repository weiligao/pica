import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { POST as setBorrowers } from "@/app/api/accounts/[id]/borrowers/route";
import { POST as add } from "@/app/api/properties/route";
import { DELETE as remove, PATCH as change } from "@/app/api/properties/[id]/route";
import { DELETE as unassign, POST as assign } from "@/app/api/properties/[id]/mortgages/route";
import { DELETE as removeShares, POST as setShares } from "@/app/api/properties/[id]/shares/route";
import { DELETE as removeValue, POST as setValue } from "@/app/api/properties/[id]/values/route";
import { swissToday } from "@/lib/properties";
import { propertiesFor, wealthFor } from "@/server/accounts";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import {
  accounts,
  borrowers,
  coOwners,
  documents,
  properties,
  propertyShares,
  statements,
  users,
} from "@/server/db/schema";

// The routes with a real database, and what comes of it in the totals. Who is signed in is faked.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  family = await addSampleFamily(local.db);
});

type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
/** Beat, who isn't the owner, unless somebody else is given. */
async function call(
  route: Route,
  id: string,
  body: unknown,
  { as = "beat", origin = "https://pica.example" }: { as?: string | null; origin?: string } = {},
) {
  vi.mocked(sessionUser).mockResolvedValue(as === null ? null : { id: as, name: as, isOwner: as === "anna" });
  const request = new Request("https://pica.example/api/x", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify(body),
  });
  const response = await route(request, { params: Promise.resolve({ id }) });
  return { status: response.status, body: (await response.json()) as { id?: string; error?: string } };
}
const OK = { status: 200, body: {} };
const NOT_FOUND = { status: 404, body: { error: "not_found" } };

const share = (owner: unknown, numerator = 1, denominator = 1) => ({ owner, numerator, denominator });
const anna = { user: "anna" };
const beat = { user: "beat" };
const erika = { name: "Erika", isFamily: false };
const xaver = { name: "Xaver", isFamily: true };
const flat = {
  ...{ name: "Wohnung", kind: "flat", country: "CH", address: null, currency: "CHF", firstDay: "2020-01-01" },
  shares: [share(anna, 1, 2), share(beat, 1, 2)],
};
async function addFlat(part: object = {}) {
  const { status, body } = await call(add, "", { ...flat, ...part });
  expect(status).toBe(200);
  return body.id ?? "";
}
const value = (day: string, amount: string) => ({ day, value: amount, source: "estimate" });

/** A mortgage of Anna's with a statement, and its borrowers as printed. */
async function addMortgage(owed: { name: string; numerator?: number; denominator?: number }[], currency = "CHF") {
  const [bank] = await local.db.query.banks.findMany();
  const id = crypto.randomUUID();
  await local.db.insert(accounts).values({
    ...{ id, bankId: bank?.id ?? "", type: "mortgage", lastDigits: "8888", currency, fileLabel: id },
    holderId: "anna",
  });
  const documentId = crypto.randomUUID();
  const statementId = crypto.randomUUID();
  const file = { onedriveId: documentId, name: "a.pdf", folder: "x", status: "filed" } as const;
  await local.db.insert(documents).values({ id: documentId, ...file });
  const day = { firstDay: "2026-11-30", lastDay: "2026-11-30", kind: "loan" as const, closing: "-500000.00" };
  await local.db.insert(statements).values({ id: statementId, accountId: id, documentId, ...day });
  if (owed.length > 0) {
    await local.db.insert(borrowers).values(owed.map((each, position) => ({ statementId, position, ...each })));
  }
  return id;
}

/** Whose money is how much, of what counts in totals. */
const counted = async () =>
  (await wealthFor("anna"))
    .filter(({ counts, balance }) => counts && balance !== null)
    .map(({ type, holder, balance }) => [type, holder?.name ?? null, balance]);

describe("the value of a property", () => {
  it("counts by everybody's shares once there is one, the latest up to today", async () => {
    const id = await addFlat();
    expect(await counted()).toEqual([]);
    expect(await call(setValue, id, value("2026-06-01", "900000.01"))).toEqual(OK);
    expect(await call(setValue, id, value("2020-01-01", "700000.00"))).toEqual(OK);
    expect(await counted()).toEqual([
      ["property", "Anna", "450000.00"],
      ["property", "Beat", "450000.01"],
    ]);
    const on = async (day: string) => (await propertiesFor("anna", day))[0]?.value?.value ?? null;
    expect(await on("2026-05-31")).toBe("700000.00");
    expect(await on("2019-12-31")).toBeNull();
  });

  it("is replaced by another one for the same day, and can be deleted", async () => {
    const id = await addFlat({ shares: [share(anna)] });
    await call(setValue, id, value("2026-06-01", "900000.00"));
    await call(setValue, id, value("2026-06-01", "90.00"));
    expect(await counted()).toEqual([["property", "Anna", "90.00"]]);
    expect(await call(removeValue, id, { day: "2026-06-01" })).toEqual(OK);
    expect(await call(removeValue, id, { day: "2026-06-01" })).toEqual(NOT_FOUND);
    expect(await counted()).toEqual([]);
  });

  it("leaves out what belongs to somebody outside the family, but not who hasn't joined yet", async () => {
    const id = await addFlat({ shares: [share(xaver, 3, 10), share(erika, 1, 5), share(anna, 1, 2)] });
    await call(setValue, id, value("2026-06-01", "100.00"));
    expect(await counted()).toEqual([
      ["property", "Anna", "50.00"],
      ["property", "Xaver", "30.00"],
    ]);
  });
});

describe("the shares of a property", () => {
  const sharesOf = async () =>
    (await propertiesFor("anna"))[0]?.shares.map(({ firstDay, shares }) => [
      firstDay,
      ...shares.map(({ owner, numerator, denominator }) => `${owner.name} ${numerator}/${denominator}`),
    ]);

  it("count from their day on, and keep the earlier ones", async () => {
    const id = await addFlat();
    await call(setValue, id, value("2020-01-01", "100.00"));
    expect(await call(setShares, id, { firstDay: "2026-01-01", shares: [share(beat)] })).toEqual(OK);
    expect(await sharesOf()).toEqual([
      ["2026-01-01", "Beat 1/1"],
      ["2020-01-01", "Anna 1/2", "Beat 1/2"],
    ]);
    expect(await counted()).toEqual([["property", "Beat", "100.00"]]);
    expect((await propertiesFor("anna", "2025-12-31"))[0]?.value?.parts.map(({ amount }) => amount)).toEqual([
      "50.00",
      "50.00",
    ]);
  });

  it("are replaced by others for the same day, and deleted unless they are the last", async () => {
    const id = await addFlat();
    await call(setShares, id, { firstDay: "2020-01-01", shares: [share(anna)] });
    expect(await sharesOf()).toEqual([["2020-01-01", "Anna 1/1"]]);
    expect(await call(removeShares, id, { firstDay: "2020-01-01" })).toEqual(NOT_FOUND);
    await call(setShares, id, { firstDay: "2021-01-01", shares: [share(beat)] });
    expect(await call(removeShares, id, { firstDay: "2022-01-01" })).toEqual(NOT_FOUND);
    expect(await call(removeShares, id, { firstDay: "2020-01-01" })).toEqual(OK);
    expect(await sharesOf()).toEqual([["2021-01-01", "Beat 1/1"]]);
  });

  it("know somebody named before again, and forget who isn't named anymore", async () => {
    const id = await addFlat({ shares: [share(erika)] });
    const [known] = await local.db.select().from(coOwners);
    const again = { firstDay: "2020-01-01", shares: [share({ coOwner: known?.id }, 1, 2), share(anna, 1, 2)] };
    expect(await call(setShares, id, again)).toEqual(OK);
    expect(await local.db.select().from(coOwners)).toEqual([known]);
    await call(setShares, id, { firstDay: "2020-01-01", shares: [share(anna)] });
    expect(await local.db.$count(coOwners)).toBe(0);
  });

  it("are open again when somebody is removed from Pica, and still count", async () => {
    const id = await addFlat({ shares: [share(beat)] });
    await call(setValue, id, value("2026-06-01", "100.00"));
    await local.db.delete(users).where(eq(users.id, "beat"));
    expect(await counted()).toEqual([["property", null, "100.00"]]);
  });

  it("stay as they were if somebody doesn't exist", async () => {
    const id = await addFlat();
    const before = await sharesOf();
    for (const owner of [{ user: "nobody" }, { coOwner: crypto.randomUUID() }]) {
      const result = await call(setShares, id, { firstDay: "2020-01-01", shares: [share(owner)] });
      expect(result).toEqual({ status: 400, body: { error: "unknown_owner" } });
    }
    expect(await sharesOf()).toEqual(before);
    expect((await call(add as Route, "", { ...flat, shares: [share({ user: "nobody" })] })).status).toBe(400);
    expect(await local.db.$count(properties)).toBe(1);
  });
});

describe("a mortgage", () => {
  const half = { numerator: 1, denominator: 2 };

  it("counts only once its property has a value", async () => {
    const mortgage = await addMortgage([]);
    const id = await addFlat();
    const counts = async () =>
      (await wealthFor("anna")).filter((each) => each.id === mortgage).map((each) => each.counts);
    expect(await counts()).toEqual([false]);
    expect(await call(assign, id, { account: mortgage })).toEqual(OK);
    expect(await counts()).toEqual([false]);
    await call(setValue, id, value("2026-06-01", "900000.00"));
    expect(await counts()).toEqual([true, true]);
    await call(unassign, id, { account: mortgage });
    expect(await counts()).toEqual([false]);
  });

  it("is divided like the property until somebody says who the printed names are", async () => {
    const mortgage = await addMortgage([
      { name: "Anna Muster", numerator: 1, denominator: 4 },
      { name: "E. Beispiel", numerator: 3, denominator: 4 },
    ]);
    const id = await addFlat();
    await call(setValue, id, value("2026-06-01", "900000.00"));
    await call(assign, id, { account: mortgage });
    const owed = async () => (await counted()).filter(([type]) => type === "mortgage");
    const byOwnership = [
      ["mortgage", "Anna", "-250000.00"],
      ["mortgage", "Beat", "-250000.00"],
    ];
    expect(await owed()).toEqual(byOwnership);
    expect(await call(setBorrowers, mortgage, { people: [{ name: "Anna Muster", owner: anna }] })).toEqual(OK);
    expect(await owed()).toEqual(byOwnership);
    await call(setBorrowers, mortgage, { people: [{ name: "E. Beispiel", owner: erika }] });
    // The rest is owed by somebody outside the family.
    expect(await owed()).toEqual([["mortgage", "Anna", "-125000.00"]]);
    await call(setBorrowers, mortgage, { people: [{ name: "E. Beispiel", owner: beat }] });
    expect(await owed()).toEqual([
      ["mortgage", "Anna", "-125000.00"],
      ["mortgage", "Beat", "-375000.00"],
    ]);
    expect(await local.db.$count(coOwners)).toBe(0);
  });

  it("can be one of several of the same property", async () => {
    const id = await addFlat();
    await call(setValue, id, value("2026-01-01", "1200000.00"));
    for (const mortgage of [await addMortgage([]), await addMortgage([])]) {
      expect(await call(assign, id, { account: mortgage })).toEqual(OK);
      // Twice changes nothing.
      expect(await call(assign, id, { account: mortgage })).toEqual(OK);
    }
    expect((await counted()).filter(([type]) => type === "mortgage")).toHaveLength(4);
  });

  it("is divided by value if it is for several properties", async () => {
    const mortgage = await addMortgage([]);
    const [id, garage] = [await addFlat(), await addFlat({ kind: "garage", shares: [share(anna)] })];
    // The older one comes first and gets the odd cent: made in the same millisecond, their random IDs would decide.
    await local.db
      .update(properties)
      .set({ createdAt: new Date("2020-01-01") })
      .where(eq(properties.id, id));
    for (const property of [id, garage]) {
      await call(assign, property, { account: mortgage });
    }
    const owed = async () => (await counted()).filter(([type]) => type === "mortgage");
    const partOf = async (property: string) =>
      (await propertiesFor("anna")).find((each) => each.id === property)?.mortgages.map(({ part }) => part);
    await call(setValue, id, value("2026-01-01", "900000.00"));
    expect([await partOf(id), await partOf(garage)]).toEqual([["-500000.00"], [null]]);
    await call(setValue, garage, value("2026-01-01", "50000.00"));
    expect([await partOf(id), await partOf(garage)]).toEqual([["-473684.21"], ["-26315.79"]]);
    expect(await owed()).toEqual([
      ["mortgage", "Anna", "-236842.10"],
      ["mortgage", "Beat", "-236842.11"],
      ["mortgage", "Anna", "-26315.79"],
    ]);
    await call(remove, id, null);
    expect(await owed()).toEqual([["mortgage", "Anna", "-500000.00"]]);
  });

  it("can't be for properties with different currencies", async () => {
    const mortgage = await addMortgage([]);
    await call(assign, await addFlat(), { account: mortgage });
    const result = await call(assign, await addFlat({ currency: "EUR" }), { account: mortgage });
    expect(result).toEqual({ status: 400, body: { error: "other_currency" } });
  });

  it("stays when its property is deleted, and counts no longer", async () => {
    const mortgage = await addMortgage([
      { name: "Anna Muster", ...half },
      { name: "Beat Muster", ...half },
    ]);
    const id = await addFlat({ shares: [share(erika)] });
    await call(setValue, id, value("2026-06-01", "900000.00"));
    await call(assign, id, { account: mortgage });
    expect(await call(remove, id, null)).toEqual(OK);
    expect(await call(remove, id, null)).toEqual(NOT_FOUND);
    expect(await counted()).toEqual([]);
    expect((await wealthFor("anna")).find((each) => each.id === mortgage)?.balance).toBe("-500000.00");
    expect(await local.db.$count(propertyShares)).toBe(0);
    expect(await local.db.$count(coOwners)).toBe(0);
  });

  it("has to be one", async () => {
    const result = await call(assign, await addFlat(), { account: family.everyday });
    expect(result).toEqual({ status: 400, body: { error: "not_a_mortgage" } });
  });
});

it("changes what a property is called, its kind, country and address", async () => {
  const id = await addFlat();
  expect(await call(change, id, { name: " Garage ", kind: "garage", country: "DE", address: " Musterweg 1 " })).toEqual(
    OK,
  );
  expect((await propertiesFor("anna"))[0]).toMatchObject({
    name: "Garage",
    kind: "garage",
    country: "DE",
    address: "Musterweg 1",
  });
  expect(await call(change, id, { name: "Wohnung", kind: "flat", country: "CH", address: " " })).toEqual(OK);
  expect((await propertiesFor("anna"))[0]).toMatchObject({ kind: "flat", address: null });
});

it("refuses wrong input", async () => {
  const id = await addFlat();
  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const wrong: [Route, unknown][] = [
    [add, { ...flat, name: " " }],
    [add, { ...flat, kind: "castle" }],
    [add, { ...flat, currency: "XXX" }],
    [add, { ...flat, firstDay: tomorrow }],
    [add, { ...flat, shares: [] }],
    [add, { ...flat, shares: [share(anna, 1, 2)] }],
    [add, { ...flat, shares: [share(anna, 1, 2), share(anna, 1, 2)] }],
    [change, { name: "x", kind: "flat", country: "CH", address: null, currency: "EUR" }],
    [change, { name: "x", kind: "flat", country: "CH", address: "x".repeat(201) }],
    [setShares, { firstDay: "2026-02-30", shares: [share(anna)] }],
    [setShares, { firstDay: "2026-01-01", shares: [share({ name: "", isFamily: true })] }],
    [setValue, value("2026-01-01", "0.00")],
    [setValue, value("2026-01-01", "-1.00")],
    [setValue, value("2026-01-01", "1000")],
    [setValue, value(tomorrow, "1.00")],
    [removeValue, {}],
    [removeShares, {}],
    [setBorrowers, { people: [] }],
    [assign, { account: "x" }],
    [unassign, {}],
  ];
  for (const [route, body] of wrong) {
    expect([body, await call(route, id, body)]).toEqual([body, { status: 400, body: { error: "invalid" } }]);
  }
  expect((await call(setValue, id, value(swissToday(), "1.00"))).status).toBe(200);
});

it("finds nothing unknown, and refuses strangers and other sites", async () => {
  const id = await addFlat();
  const right: [Route, unknown][] = [
    [change, { name: "x", kind: "flat", country: "CH", address: null }],
    [remove, null],
    [setShares, { firstDay: "2026-01-01", shares: [share(anna)] }],
    [removeShares, { firstDay: "2020-01-01" }],
    [setValue, value("2026-01-01", "1.00")],
    [removeValue, { day: "2026-01-01" }],
    [assign, { account: family.everyday }],
    [unassign, { account: family.everyday }],
    [setBorrowers, { people: [{ name: "x", owner: anna }] }],
  ];
  for (const [route, body] of right) {
    for (const unknown of [crypto.randomUUID(), "x"]) {
      expect(await call(route, unknown, body)).toEqual(NOT_FOUND);
    }
    expect((await call(route, id, body, { as: null })).status).toBe(401);
    expect((await call(route, id, body, { origin: "https://evil.example" })).status).toBe(403);
  }
  expect((await call(add as Route, "", flat, { as: null })).status).toBe(401);
  expect(await propertiesFor("nobody")).toEqual([]);
  expect(await wealthFor("nobody")).toEqual([]);
});
