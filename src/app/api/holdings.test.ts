import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { PATCH } from "@/app/api/holdings/[id]/route";
import { wealthFor } from "@/server/accounts";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { documents, holdings, statements } from "@/server/db/schema";
import { holdingsOf } from "@/server/figures";

// The route with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

const FUND = crypto.randomUUID();
const CASH = crypto.randomUUID();

let local: Awaited<ReturnType<typeof createLocalDb>>;
let accountId: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());

const fund = { name: "Fund", isin: "CH0000000015", class: "shares", currency: "CHF", isPriceInPercent: false } as const;
async function addStatement(lastDay: string, positions: Omit<typeof holdings.$inferInsert, "statementId">[] | null) {
  const [id, documentId] = [crypto.randomUUID(), crypto.randomUUID()];
  const file = { onedriveId: id, name: "a.pdf", folder: "a", status: "filed" } as const;
  await local.db.insert(documents).values({ id: documentId, ...file });
  const days = positions ? { firstDay: lastDay, lastDay } : { firstDay: "2026-12-01", lastDay };
  const kind = positions ? ("holdings" as const) : ("movements" as const);
  const opening = positions ? null : "1.00";
  await local.db.insert(statements).values({ id, accountId, documentId, kind, opening, closing: "1.00", ...days });
  if (positions) {
    await local.db.insert(holdings).values(positions.map((each) => ({ ...each, statementId: id })));
  }
  return id;
}
let statementId: string;
beforeEach(async () => {
  await emptyTables(local.client);
  accountId = (await addSampleFamily(local.db)).beatPension;
  statementId = await addStatement("2026-11-30", [
    { ...fund, id: FUND, position: 0, value: "70.00" },
    { ...fund, position: 1, isin: "CH0000000023", value: "20.00" },
    { ...fund, id: CASH, position: 2, isin: null, class: "cash", value: "10.00" },
    { ...fund, position: 3, isin: null, class: "cash", value: "99.00", ownAccount: "1234" },
  ]);
});

async function patch(userId: string | null, id: string, body: unknown, origin = "https://pica.example") {
  vi.mocked(sessionUser).mockResolvedValue(
    userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
  );
  const request = new Request("https://pica.example/api/holdings/x", {
    method: "PATCH",
    headers: { origin },
    body: JSON.stringify(body),
  });
  return (await PATCH(request, { params: Promise.resolve({ id }) })).status;
}
const classes = async (id = statementId) => (await holdingsOf("anna", id)).map((each) => each.class);
const held = async () =>
  (await wealthFor("anna")).find(({ id }) => id === accountId)?.held?.sort((a, b) => a.class.localeCompare(b.class)) ??
  null;

it("applies to the same security on every statement, also later ones, and to no other", async () => {
  expect(await patch("beat", FUND, { class: "mixed" })).toBe(200);
  // The largest value first: the cash of another account, then the fund.
  expect(await classes()).toEqual(["cash", "mixed", "shares", "cash"]);
  const later = await addStatement("2026-12-31", [{ ...fund, position: 0, value: "1.00" }]);
  expect(await classes(later)).toEqual(["mixed"]);
  expect(await patch("anna", FUND, { class: "bonds" })).toBe(200);
  expect(await classes(later)).toEqual(["bonds"]);
});

it("counts in what an account holds, without cash that is on another account", async () => {
  expect(await held()).toEqual([
    { class: "cash", value: "10.00" },
    { class: "shares", value: "90.00" },
  ]);
  await patch("anna", FUND, { class: "mixed" });
  expect(await held()).toEqual([
    { class: "cash", value: "10.00" },
    { class: "mixed", value: "70.00" },
    { class: "shares", value: "20.00" },
  ]);
  expect(await wealthFor("nobody")).toEqual([]);
});

it("doesn't know what an account holds after a later statement of payments", async () => {
  await addStatement("2026-12-31", null);
  expect(await held()).toEqual([]);
  await local.db.delete(statements).where(eq(statements.kind, "holdings"));
  expect(await held()).toBeNull();
});

it("finds no unknown position, and none without an ISIN", async () => {
  for (const id of [crypto.randomUUID(), "x", CASH]) {
    expect(await patch("anna", id, { class: "cash" })).toBe(404);
  }
});

it("refuses wrong input, strangers and other sites", async () => {
  expect(await patch("anna", FUND, { class: "gold" })).toBe(400);
  expect(await patch("anna", FUND, {})).toBe(400);
  expect(await patch(null, FUND, { class: "cash" })).toBe(401);
  expect(await patch("anna", FUND, { class: "cash" }, "https://evil.example")).toBe(403);
  expect(await classes()).toEqual(["cash", "shares", "shares", "cash"]);
});
