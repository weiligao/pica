import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { PATCH } from "@/app/api/payments/[id]/route";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { documents, payments, statements } from "@/server/db/schema";
import { statementWithPayments } from "@/server/figures";

// The route with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

const SHOP = crypto.randomUUID();
const SHOP_AGAIN = crypto.randomUUID();
const NOBODY = crypto.randomUUID();

let local: Awaited<ReturnType<typeof createLocalDb>>;
let statementId: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  const { everyday: accountId } = await addSampleFamily(local.db);
  const documentId = crypto.randomUUID();
  await local.db
    .insert(documents)
    .values({ id: documentId, onedriveId: "a", name: "a.pdf", folder: "a", status: "filed" });
  statementId = crypto.randomUUID();
  const period = { firstDay: "2026-11-01", lastDay: "2026-11-30", opening: "100.00", closing: "70.00" };
  await local.db.insert(statements).values({ id: statementId, accountId, documentId, ...period });
  const payment = { statementId, day: "2026-11-02", amount: "-10.00", text: "x" };
  await local.db.insert(payments).values([
    { ...payment, id: SHOP, position: 0, payee: "Café Müller", category: "restaurants" },
    { ...payment, id: SHOP_AGAIN, position: 1, payee: "CAFÉ MÜLLER", category: null },
    { ...payment, id: NOBODY, position: 2 },
  ]);
});

async function patch(userId: string | null, id: string, body: unknown, origin = "https://pica.example") {
  vi.mocked(sessionUser).mockResolvedValue(
    userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
  );
  const request = new Request("https://pica.example/api/payments/x", {
    method: "PATCH",
    headers: { origin },
    body: JSON.stringify(body),
  });
  return (await PATCH(request, { params: Promise.resolve({ id }) })).status;
}
const categories = async () =>
  (await statementWithPayments("anna", statementId))?.payments.map(({ category }) => category);

it("shows Claude's suggestion until somebody chooses", async () => {
  expect(await categories()).toEqual(["restaurants", null, null]);
});

it("applies to every payment with the payee, however it is written, also to later ones", async () => {
  expect(await patch("beat", SHOP, { category: "leisure", isForPayee: true })).toBe(200);
  expect(await categories()).toEqual(["leisure", "leisure", null]);
  const later = { statementId, position: 3, day: "2026-11-03", amount: "-1.00", text: "x", payee: "café müller" };
  await local.db.insert(payments).values({ ...later, category: "groceries" });
  expect(await categories()).toEqual(["leisure", "leisure", null, "leisure"]);
  expect(await patch("anna", SHOP_AGAIN, { category: "cash", isForPayee: true })).toBe(200);
  expect(await categories()).toEqual(["cash", "cash", null, "cash"]);
});

it("applies to one payment alone, until its payee gets a category from it", async () => {
  expect(await patch("anna", SHOP, { category: "leisure", isForPayee: true })).toBe(200);
  expect(await patch("anna", SHOP, { category: "travel", isForPayee: false })).toBe(200);
  expect(await patch("anna", SHOP, { category: "donations", isForPayee: false })).toBe(200);
  expect(await patch("anna", NOBODY, { category: "cash", isForPayee: false })).toBe(200);
  expect(await categories()).toEqual(["donations", "leisure", "cash"]);
  expect(await patch("anna", SHOP, { category: "shopping", isForPayee: true })).toBe(200);
  expect(await categories()).toEqual(["shopping", "shopping", "cash"]);
});

it("goes with an undone import, but stays for the payee", async () => {
  await patch("anna", SHOP, { category: "leisure", isForPayee: true });
  await patch("anna", NOBODY, { category: "cash", isForPayee: false });
  await local.db.delete(statements).where(eq(statements.id, statementId));
  const { rows } = await local.client.query(
    "SELECT (SELECT count(*)::int FROM payment_categories) AS one, (SELECT count(*)::int FROM payee_categories) AS payee",
  );
  expect(rows).toEqual([{ one: 0, payee: 1 }]);
});

it("finds no unknown payment, and no payee where there is none", async () => {
  for (const id of [crypto.randomUUID(), "x"]) {
    expect(await patch("anna", id, { category: "cash", isForPayee: false })).toBe(404);
  }
  expect(await patch("anna", NOBODY, { category: "cash", isForPayee: true })).toBe(404);
});

it("refuses wrong input, strangers and other sites", async () => {
  const right = { category: "cash", isForPayee: false };
  expect(await patch("anna", SHOP, { ...right, category: "gold" })).toBe(400);
  expect(await patch("anna", SHOP, { category: "cash" })).toBe(400);
  expect(await patch(null, SHOP, right)).toBe(401);
  expect(await patch("anna", SHOP, right, "https://evil.example")).toBe(403);
  expect(await categories()).toEqual(["restaurants", null, null]);
});
