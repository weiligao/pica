import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { DELETE as removeProperty } from "@/app/api/properties/[id]/route";
import { DELETE as deleteContact } from "@/app/api/tenancies/[id]/contact/route";
import { DELETE as removeDeposit, POST as setDeposit } from "@/app/api/tenancies/[id]/deposit/route";
import { DELETE as removeRents, POST as setRents } from "@/app/api/tenancies/[id]/rents/route";
import { DELETE as remove, PATCH as change } from "@/app/api/tenancies/[id]/route";
import { POST as add } from "@/app/api/tenancies/route";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { properties, tenancies } from "@/server/db/schema";
import { contactsToDelete, tenanciesOf } from "@/server/tenancies";

// The routes with a real database. Who is signed in is faked.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
let flat: string;
let garage: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  await addSampleFamily(local.db);
  flat = await addProperty("Wohnung");
  garage = await addProperty("Parkplatz");
});

async function addProperty(name: string, currency = "CHF") {
  const id = crypto.randomUUID();
  await local.db.insert(properties).values({ id, name, kind: "flat", country: "CH", currency });
  return id;
}

type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
async function call(route: Route, id: string, body?: unknown, as: string | null = "beat") {
  vi.mocked(sessionUser).mockResolvedValue(as === null ? null : { id: as, name: as, isOwner: as === "anna" });
  const request = new Request("https://pica.example/api/x", {
    method: "POST",
    headers: { origin: "https://pica.example" },
    body: JSON.stringify(body),
  });
  return (await route(request, { params: Promise.resolve({ id }) })).status;
}

const details = {
  ...{ name: "Petra", phone: "+41 00 000 00 00", email: "petra@example.com" },
  ...{ firstDay: "2025-01-01", lastDay: null as string | null },
};
const rent = (
  propertyId: string,
  net: string,
  additionalCosts: string | null = null,
  indexMonth: string | null = null,
) => ({
  ...{ propertyId, net, additionalCosts, indexMonth },
});
/** One for both properties, with its ID. */
async function addPetra(changes: Partial<typeof details> = {}) {
  const rents = [rent(flat, "1500.00", "200.00"), rent(garage, "150.00")];
  expect(await call(add, "", { ...details, ...changes, rents })).toBe(200);
  const [tenancy] = await tenanciesOf("anna", flat);
  return tenancy?.id ?? "";
}

describe("a tenancy", () => {
  it("has a rent for each of its properties and is seen on both", async () => {
    const id = await addPetra();
    const expected = {
      ...{ id, ...details, deposit: null },
      rents: expect.arrayContaining([
        { ...rent(flat, "1500.00", "200.00"), firstDay: "2025-01-01" },
        { ...rent(garage, "150.00"), firstDay: "2025-01-01" },
      ]),
    };
    expect(await tenanciesOf("anna", flat)).toEqual([expected]);
    expect(await tenanciesOf("anna", garage)).toEqual([expected]);
  });

  it("needs somebody signed in, properties with one currency, and proper input", async () => {
    const euro = await addProperty("Ferienwohnung", "EUR");
    const rents = [rent(flat, "1500.00")];
    expect(await call(add, "", { ...details, rents }, null)).toBe(401);
    expect(await call(add, "", { ...details, rents: [...rents, rent(euro, "1.00")] })).toBe(404);
    expect(await call(add, "", { ...details, rents: [rent(crypto.randomUUID(), "1.00")] })).toBe(404);
    for (const wrong of [
      { rents: [] },
      { rents: [...rents, ...rents] },
      { rents: [rent(flat, "-1.00")] },
      { rents: [rent(flat, "1.00", null, "2022-13")] },
      { rents: [rent(flat, "1.00", null, "2099-01")] },
      { rents, lastDay: "2024-12-31" },
      { rents, phone: "javascript:1" },
      { rents, email: "petra" },
      { rents, name: " " },
    ]) {
      expect(await call(add, "", { ...details, ...wrong })).toBe(400);
    }
    expect(await local.db.$count(tenancies)).toBe(0);
  });

  it("keeps earlier rents, and its first ones move with its first day", async () => {
    const id = await addPetra();
    const raise = { firstDay: "2026-04-01", rents: [rent(flat, "1560.00")] };
    expect(await call(setRents, id, raise)).toBe(200);
    expect(await call(setRents, id, { ...raise, rents: [rent(flat, "1570.00")] })).toBe(200);
    expect(await call(setRents, id, { ...raise, firstDay: "2024-12-31" })).toBe(409);
    expect(await call(setRents, crypto.randomUUID(), raise)).toBe(404);
    expect(await call(change, id, { ...details, firstDay: "2026-04-01" })).toBe(409);
    expect(await call(change, id, { ...details, lastDay: "2026-03-31" })).toBe(409);
    expect(await call(change, id, { ...details, lastDay: "2026-04-01" })).toBe(200);
    expect(await call(change, id, { ...details, firstDay: "2025-02-01", lastDay: "2026-12-31" })).toBe(200);
    expect(await call(setRents, id, { ...raise, firstDay: "2027-01-01" })).toBe(409);
    const ofFlat = async () =>
      (await tenanciesOf("anna", flat))[0]?.rents
        .filter(({ propertyId }) => propertyId === flat)
        .map(({ firstDay, net }) => [firstDay, net]);
    expect(await ofFlat()).toEqual([
      ["2026-04-01", "1570.00"],
      ["2025-02-01", "1500.00"],
    ]);
    expect(await call(removeRents, id, { firstDay: "2025-02-01" })).toBe(404);
    expect(await call(removeRents, id, { firstDay: "2026-04-01" })).toBe(200);
    expect(await ofFlat()).toEqual([["2025-02-01", "1500.00"]]);
  });

  it("is deleted with the last of its properties, or by itself", async () => {
    await addPetra();
    expect(await call(removeProperty, flat)).toBe(200);
    expect(await tenanciesOf("anna", garage)).toHaveLength(1);
    expect(await call(removeProperty, garage)).toBe(200);
    expect(await local.db.$count(tenancies)).toBe(0);

    flat = await addProperty("Wohnung");
    garage = await addProperty("Parkplatz");
    const id = await addPetra();
    expect(await call(remove, id)).toBe(200);
    expect(await call(remove, id)).toBe(404);
    expect(await tenanciesOf("anna", flat)).toEqual([]);
  });
});

describe("a deposit", () => {
  const deposit = {
    ...{ agreed: "4500.00", bank: "Musterbank", isTenants: true, paidOn: "2024-12-20", returnedOn: null },
    ...{ balance: "4501.10", balanceDay: "2025-12-31" },
  };

  it("is saved, replaced and deleted", async () => {
    const id = await addPetra();
    const saved = async () => (await tenanciesOf("anna", flat))[0]?.deposit;
    expect(await call(setDeposit, id, { ...deposit, agreed: "4000.00" })).toBe(200);
    expect(await call(setDeposit, id, deposit)).toBe(200);
    expect(await saved()).toEqual(deposit);
    for (const wrong of [
      { agreed: "0.00" },
      { balanceDay: null },
      { paidOn: null, returnedOn: "2025-01-01" },
      { returnedOn: "2024-12-19" },
      { paidOn: "9999-01-01" },
    ]) {
      expect(await call(setDeposit, id, { ...deposit, ...wrong })).toBe(400);
    }
    expect(await call(setDeposit, crypto.randomUUID(), deposit)).toBe(404);
    expect(await call(removeDeposit, id)).toBe(200);
    expect(await call(removeDeposit, id)).toBe(404);
    expect(await saved()).toBeNull();
  });
});

describe("a tenant's phone number and e-mail", () => {
  it("can be deleted once the tenancy is over, and the history stays", async () => {
    const id = await addPetra();
    expect(await contactsToDelete("anna")).toEqual([]);
    expect(await call(deleteContact, id)).toBe(404);
    expect(await call(change, id, { ...details, phone: null, lastDay: "2025-12-31" })).toBe(200);
    expect(await contactsToDelete("anna", "2025-12-31")).toEqual([]);
    const both = [
      { id: garage, name: "Parkplatz" },
      { id: flat, name: "Wohnung" },
    ];
    expect(await contactsToDelete("anna", "2026-01-01")).toEqual([
      { id, name: "Petra", lastDay: "2025-12-31", properties: both },
    ]);
    expect(await call(deleteContact, id, undefined, null)).toBe(401);
    expect(await call(deleteContact, id)).toBe(200);
    expect(await contactsToDelete("anna")).toEqual([]);
    const [tenancy] = await tenanciesOf("anna", flat);
    expect(tenancy).toMatchObject({ name: "Petra", phone: null, email: null });
    expect(tenancy?.rents).toHaveLength(2);
  });
});
