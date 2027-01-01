import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { POST } from "@/app/api/payments/[id]/checks/route";
import { PATCH } from "@/app/api/suspicion-limits/route";
import type { Category } from "@/lib/categories";
import { limitsWith } from "@/lib/suspicious";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { companyExpenses, documents, paymentChecks, payments, statements, suspicionLimits } from "@/server/db/schema";
import { suspicionLimitsFor, suspiciousPayments } from "@/server/suspicious";

// The route with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

type Row = [day: string, amount: string, payee: string, category?: Category];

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

/** One statement for all of 2026. Returns the payments' IDs. */
async function add(accountId: string, rows: Row[]) {
  const documentId = crypto.randomUUID();
  const file = { id: documentId, onedriveId: documentId, name: "a.pdf", folder: "a", status: "filed" } as const;
  await local.db.insert(documents).values(file);
  const period = { firstDay: "2026-01-01", lastDay: "2026-12-31", opening: "0.00", closing: "0.00" };
  const statementId = crypto.randomUUID();
  await local.db.insert(statements).values({ id: statementId, accountId, documentId, ...period });
  const added = rows.map(([day, amount, payee, category], position) => ({
    ...{ id: crypto.randomUUID(), statementId, position, text: payee },
    ...{ day, amount, payee, category },
  }));
  await local.db.insert(payments).values(added);
  return added.map(({ id }) => id);
}
async function note(userId: string | null, id: string, body: unknown, origin = "https://pica.example") {
  vi.mocked(sessionUser).mockResolvedValue(
    userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
  );
  const init = { method: "POST", headers: { origin }, body: JSON.stringify(body) };
  const request = new Request(`https://pica.example/api/payments/${id}/checks`, init);
  return (await POST(request, { params: Promise.resolve({ id }) })).status;
}
const found = async (userId = "anna") =>
  (await suspiciousPayments(userId)).map(({ payment, reasons }) => [payment.id, ...reasons.map(({ kind }) => kind)]);

it("points a payment out until anybody in the family says that it is in order", async () => {
  const [, second = ""] = await add(family.everyday, [
    ["2026-11-02", "-80.00", "Muster"],
    ["2026-11-03", "-80.00", "Muster"],
  ]);
  expect(await found()).toEqual([[second, "twice"]]);
  expect(await found("nobody")).toEqual([]);
  expect(await note("beat", second, { kinds: ["high"] })).toBe(200);
  expect(await found()).toEqual([[second, "twice"]]);
  expect(await note("beat", second, { kinds: ["high", "twice"] })).toBe(200);
  expect(await found()).toEqual([]);

  await local.db.delete(payments).where(eq(payments.id, second));
  expect(await local.db.$count(paymentChecks)).toBe(0);
});

it("leaves out transfers, and accounts that aren't for spending", async () => {
  await add(family.everyday, [
    ["2026-01-02", "-1.00", "Kiosk"],
    ["2026-11-02", "-900.00", "Cora", "family_transfer"],
    ["2026-11-03", "-700.00", "Sparen"],
  ]);
  await add(family.beatSavings, [["2026-11-03", "700.00", "Anna"]]);
  await add(family.beatPension, [
    ["2026-01-02", "-1.00", "Kiosk"],
    ["2026-11-02", "-800.00", "Fonds"],
  ]);
  expect(await found()).toEqual([]);
});

it("finds a salary that didn't come, although the employer paid expenses back in between", async () => {
  const ids = await add(family.everyday, [
    ["2026-05-25", "5000.00", "Beispiel AG", "income"],
    ["2026-06-25", "5000.00", "Beispiel AG", "income"],
    ["2026-07-24", "5000.00", "Beispiel AG", "income"],
    ["2026-08-10", "64.00", "Beispiel AG"],
    ["2026-08-25", "5000.00", "Beispiel AG", "income"],
  ]);
  expect(await found()).toEqual([]);
  await local.db.insert(companyExpenses).values({ paymentId: ids[3] ?? "" });
  expect(await found()).toEqual([[ids[4], "overdue"]]);
});

it("refuses wrong input, unknown payments, strangers and other sites", async () => {
  const [id = ""] = await add(family.everyday, [["2026-11-02", "-80.00", "Muster"]]);
  const right = { kinds: ["twice"] };
  for (const body of [{ kinds: [] }, { kinds: ["other"] }, {}]) {
    expect(await note("anna", id, body)).toBe(400);
  }
  for (const unknown of [crypto.randomUUID(), "x"]) {
    expect(await note("anna", unknown, right)).toBe(404);
  }
  expect(await note(null, id, right)).toBe(401);
  expect(await note("anna", id, right, "https://evil.example")).toBe(403);
  expect(await local.db.$count(paymentChecks)).toBe(0);
});

it("lets everybody change the limits for all, and stores only what isn't usual", async () => {
  const save = async (userId: string | null, body: unknown, origin = "https://pica.example") => {
    vi.mocked(sessionUser).mockResolvedValue(
      userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
    );
    const init = { method: "PATCH", headers: { origin }, body: JSON.stringify(body) };
    return (await PATCH(new Request("https://pica.example/api/suspicion-limits", init), {})).status;
  };
  const [, second = ""] = await add(family.everyday, [
    ["2026-11-02", "-20.00", "Muster"],
    ["2026-11-03", "-20.00", "Muster"],
  ]);
  expect(await found()).toEqual([]);
  expect(await save("beat", limitsWith({ twice_from: 20 }))).toBe(200);
  expect(await found("anna")).toEqual([[second, "twice"]]);
  expect(await save("anna", limitsWith({ twice_from: 30, high_by: 0 }))).toBe(200);
  expect(await found()).toEqual([]);
  expect(await suspicionLimitsFor("beat")).toEqual(limitsWith({ twice_from: 30, high_by: 0 }));
  expect(await local.db.$count(suspicionLimits)).toBe(2);

  for (const wrong of [{ twice_within: 25 }, { high_times: 0 }, { unknown_from: 1.5 }, { high_by: -1 }]) {
    expect(await save("anna", limitsWith(wrong))).toBe(400);
  }
  expect(await save("anna", { twice_from: 20 })).toBe(400);
  expect(await save(null, limitsWith())).toBe(401);
  expect(await save("anna", limitsWith(), "https://evil.example")).toBe(403);
  expect(await local.db.$count(suspicionLimits)).toBe(2);
  expect(await save("anna", limitsWith())).toBe(200);
  expect(await local.db.$count(suspicionLimits)).toBe(0);
});
