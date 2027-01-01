import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { DELETE, PATCH } from "@/app/api/balance-alerts/[id]/route";
import { POST } from "@/app/api/balance-alerts/route";
import { sessionUser } from "@/server/auth/session";
import { balanceAlertsFor } from "@/server/balance-alerts";
import { useDatabase } from "@/server/db/client";
import { accounts, balanceAlerts, documents, statements } from "@/server/db/schema";

// The routes with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
let accountId: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  accountId = (await addSampleFamily(local.db)).everyday;
});

async function addStatement(month: string, closing: string) {
  const id = crypto.randomUUID();
  await local.db.insert(documents).values({ id, onedriveId: id, name: "a.pdf", folder: "a", status: "filed" });
  const period = { firstDay: `${month}-01`, lastDay: `${month}-28`, opening: "0.00", closing };
  await local.db.insert(statements).values({ accountId, documentId: id, ...period });
}
function request(userId: string | null, method: string, body?: unknown, origin = "https://pica.example") {
  vi.mocked(sessionUser).mockResolvedValue(
    userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
  );
  return new Request("https://pica.example/api/balance-alerts", {
    ...{ method, headers: { origin } },
    body: JSON.stringify(body),
  });
}
const wanted = (part: object = {}) => ({ accountId, side: "below", amount: "2000", ...part });
const add = async (userId: string | null, body: unknown = wanted(), origin?: string) =>
  (await POST(request(userId, "POST", body, origin), {})).status;
const note = async (userId: string | null, id: string, body: unknown) =>
  (await PATCH(request(userId, "PATCH", body), { params: Promise.resolve({ id }) })).status;
const remove = async (userId: string | null, id: string) =>
  (await DELETE(request(userId, "DELETE"), { params: Promise.resolve({ id }) })).status;
const reached = async () => (await balanceAlertsFor("anna")).map(({ isReached }) => isReached);

it("points out the latest balance until somebody says it is in order, and the next one again", async () => {
  expect(await add("beat")).toBe(200);
  expect(await reached()).toEqual([false]);
  await addStatement("2026-10", "1500.00");
  expect(await reached()).toEqual([true]);
  const [alert] = await balanceAlertsFor("beat");
  expect(alert).toMatchObject({ amount: "2000.00", account: { balance: "1500.00", balanceDay: "2026-10-28" } });
  const id = alert?.id ?? "";
  expect(await note("beat", id, { seenDay: "2026-10-28" })).toBe(200);
  expect(await reached()).toEqual([false]);
  await addStatement("2026-11", "1400.00");
  expect(await reached()).toEqual([true]);
  await addStatement("2026-12", "2000.00");
  expect(await reached()).toEqual([false]);
  expect(await balanceAlertsFor("nobody")).toEqual([]);

  expect(await remove("beat", id)).toBe(200);
  expect(await remove("beat", id)).toBe(404);
  expect(await reached()).toEqual([]);
});

it("goes with its account", async () => {
  await add("anna", wanted({ side: "above", amount: "-500.50" }));
  expect(await local.db.$count(balanceAlerts)).toBe(1);
  await local.db.delete(accounts).where(eq(accounts.id, accountId));
  expect(await local.db.$count(balanceAlerts)).toBe(0);
});

it("refuses wrong input, unknown accounts and alerts, strangers and other sites", async () => {
  for (const wrong of [{ side: "at" }, { amount: "1.234" }, { amount: "" }, { accountId: "x" }]) {
    expect(await add("anna", wanted(wrong))).toBe(400);
  }
  expect(await add("anna", wanted({ accountId: crypto.randomUUID() }))).toBe(404);
  expect(await add(null)).toBe(401);
  expect(await add("anna", wanted(), "https://evil.example")).toBe(403);
  expect(await local.db.$count(balanceAlerts)).toBe(0);
  for (const id of [crypto.randomUUID(), "x"]) {
    expect(await note("anna", id, { seenDay: "2026-10-28" })).toBe(404);
    expect(await remove("anna", id)).toBe(404);
  }
  expect(await note("anna", crypto.randomUUID(), { seenDay: "yes" })).toBe(400);
  expect(await remove(null, crypto.randomUUID())).toBe(401);
});
