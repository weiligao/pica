import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { DELETE as remove, PATCH as change } from "@/app/api/contacts/[id]/route";
import { POST as add } from "@/app/api/properties/[id]/contacts/route";
import { DELETE as unassign, POST as assign } from "@/app/api/properties/[id]/documents/route";
import { DELETE as removeProperty } from "@/app/api/properties/[id]/route";
import { MAX_CONTACTS } from "@/lib/contacts";
import type { DocumentStatus, OtherKind } from "@/lib/import/document";
import { sessionUser } from "@/server/auth/session";
import { contactsOf } from "@/server/contacts";
import { useDatabase } from "@/server/db/client";
import { contacts, documents, properties } from "@/server/db/schema";
import { documentsOf } from "@/server/property-documents";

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
  [flat, garage] = [crypto.randomUUID(), crypto.randomUUID()];
  const shared = { kind: "flat", country: "CH", currency: "CHF" } as const;
  await local.db.insert(properties).values([
    { id: flat, name: "Wohnung", ...shared },
    { id: garage, name: "Parkplatz", ...shared },
  ]);
});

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

describe("a contact", () => {
  const manager = { role: "manager", name: "Muster AG", phone: "+41 00 000 00 00", email: "muster@example.com" };

  it("is added, changed and deleted by anybody in the family, for one property", async () => {
    expect(await call(add, flat, manager)).toBe(200);
    const [contact] = await contactsOf("anna", flat);
    expect(contact).toEqual({ id: contact?.id, ...manager });
    expect(await contactsOf("anna", garage)).toEqual([]);
    const finder = { role: "tenant_finder", name: "Umzug", phone: null, email: null };
    expect(await call(change, contact?.id ?? "", finder)).toBe(200);
    expect(await contactsOf("anna", flat)).toEqual([{ id: contact?.id, ...finder }]);
    expect(await call(remove, contact?.id ?? "")).toBe(200);
    expect(await call(remove, contact?.id ?? "")).toBe(404);
    expect(await call(change, contact?.id ?? "", finder)).toBe(404);
  });

  it("needs somebody signed in, a property and proper input", async () => {
    expect(await call(add, flat, manager, null)).toBe(401);
    expect(await call(add, crypto.randomUUID(), manager)).toBe(404);
    for (const wrong of [{ role: "friend" }, { name: " " }, { phone: "javascript:1" }, { email: "muster" }]) {
      expect(await call(add, flat, { ...manager, ...wrong })).toBe(400);
    }
    expect(await local.db.$count(contacts)).toBe(0);
  });

  it("is one of a limited number, and goes with its property", async () => {
    const many = Array.from(
      { length: MAX_CONTACTS },
      () => ({ propertyId: flat, role: "manager", name: "x" }) as const,
    );
    await local.db.insert(contacts).values(many);
    expect(await call(add, flat, manager)).toBe(409);
    expect(await call(removeProperty, flat)).toBe(200);
    expect(await local.db.$count(contacts)).toBe(0);
  });
});

describe("a document", () => {
  async function addDocument(name: string, kind: OtherKind | null, status: DocumentStatus = "filed") {
    const id = crypto.randomUUID();
    const filed = kind && { kind, filedName: name, filedFolder: "Properties" };
    await local.db.insert(documents).values({ id, onedriveId: id, name, folder: "Properties", status, ...filed });
    return id;
  }
  const names = async (propertyId: string) => {
    const { assigned, assignable } = await documentsOf("anna", propertyId);
    return [assigned.map(({ name }) => name), assignable.map(({ name }) => name)];
  };

  it("can be about several properties, until somebody takes it back", async () => {
    const contract = await addDocument("2026-01-01 Mietvertrag.pdf", "rental_contract");
    await addDocument("2026-02-01 Rechnung.pdf", "invoice");
    for (const propertyId of [flat, flat, garage]) {
      expect(await call(assign, propertyId, { document: contract })).toBe(200);
    }
    const both = [["2026-01-01 Mietvertrag.pdf"], ["2026-02-01 Rechnung.pdf"]];
    expect([await names(flat), await names(garage)]).toEqual([both, both]);
    expect(await call(unassign, garage, { document: contract })).toBe(200);
    expect(await call(unassign, garage, { document: contract })).toBe(404);
    expect(await names(garage)).toEqual([[], ["2026-02-01 Rechnung.pdf", "2026-01-01 Mietvertrag.pdf"]]);
    expect(await call(removeProperty, flat)).toBe(200);
    expect(await local.db.$count(documents)).toBe(2);
  });

  it("has to be filed and of a kind that can be about a property", async () => {
    const wrong = [
      await addDocument("Auszug.pdf", null),
      await addDocument("Lohn.pdf", "salary_slip"),
      await addDocument("Alt.pdf", "property", "undone"),
      crypto.randomUUID(),
    ];
    for (const document of wrong) {
      expect(await call(assign, flat, { document })).toBe(404);
    }
    const contract = await addDocument("Mietvertrag.pdf", "rental_contract");
    expect(await call(assign, crypto.randomUUID(), { document: contract })).toBe(404);
    expect(await call(assign, flat, { document: contract }, null)).toBe(401);
    expect(await call(assign, flat, {})).toBe(400);
    expect(await names(flat)).toEqual([[], ["Mietvertrag.pdf"]]);
  });
});
