import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { POST } from "@/app/api/accounts/[id]/plans/route";
import { POST as postExtra } from "@/app/api/accounts/[id]/repayments/route";
import { DELETE } from "@/app/api/plans/[id]/route";
import { DELETE as deleteExtra } from "@/app/api/repayments/[id]/route";
import { changeAccount } from "@/server/accounts";
import { extrasOf, plansOf } from "@/server/amortization";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";

// The routes with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
/** An account of the made-up family, as a mortgage. */
let mortgage: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, banks, rate_limits CASCADE`);
  mortgage = (await addSampleFamily(local.db)).everyday;
  await changeAccount("anna", mortgage, { type: "mortgage" });
});

const PLAN = { firstDay: "2026-03-31", lastDay: null, every: "quarter", amount: "2500", rate: null };
async function call(route: typeof POST, userId: string | null, id: string, body?: object) {
  vi.mocked(sessionUser).mockResolvedValue(userId === null ? null : { id: userId, name: userId, isOwner: false });
  const request = new Request("https://pica.example/api/x", {
    method: body ? "POST" : "DELETE",
    headers: { origin: "https://pica.example" },
    body: body && JSON.stringify(body),
  });
  return (await route(request, { params: Promise.resolve({ id }) })).status;
}

it("anybody in the family saves, replaces and removes a plan", async () => {
  expect(await call(POST, "beat", mortgage, PLAN)).toBe(200);
  expect(await call(POST, "anna", mortgage, { ...PLAN, amount: "3000.50", lastDay: "2030-12-31", rate: "1.25" })).toBe(
    200,
  );
  const plans = await plansOf("anna", mortgage);
  expect(plans).toMatchObject([{ ...PLAN, amount: "3000.50", lastDay: "2030-12-31", rate: "1.25" }]);
  expect(await call(DELETE, "beat", plans[0]?.id ?? "")).toBe(200);
  expect(await call(DELETE, "beat", plans[0]?.id ?? "")).toBe(404);
  expect(await plansOf("anna", mortgage)).toEqual([]);
});

it("anybody in the family saves, replaces and removes a single repayment", async () => {
  const extra = { day: "2026-10-15", amount: "20000" };
  expect(await call(postExtra, "beat", mortgage, extra)).toBe(200);
  expect(await call(postExtra, "anna", mortgage, { ...extra, amount: "25000.50" })).toBe(200);
  const extras = await extrasOf("anna", mortgage);
  expect(extras).toMatchObject([{ day: "2026-10-15", amount: "25000.50" }]);
  expect(await call(deleteExtra, null, extras[0]?.id ?? "")).toBe(401);
  expect(await call(deleteExtra, "beat", extras[0]?.id ?? "")).toBe(200);
  expect(await call(deleteExtra, "beat", extras[0]?.id ?? "")).toBe(404);
  for (const wrong of [{ amount: "0" }, { day: "0001-01-01" }, { rate: "1" }]) {
    expect(await call(postExtra, "anna", mortgage, { ...extra, ...wrong })).toBe(400);
  }
  expect(await call(postExtra, null, mortgage, extra)).toBe(401);
  await changeAccount("anna", mortgage, { type: "savings" });
  expect(await call(postExtra, "anna", mortgage, extra)).toBe(404);
  expect(await extrasOf("anna", mortgage)).toEqual([]);
});

it("needs somebody signed in, and a mortgage or loan", async () => {
  expect(await call(POST, null, mortgage, PLAN)).toBe(401);
  expect(await call(DELETE, null, mortgage)).toBe(401);
  expect(await call(POST, "anna", crypto.randomUUID(), PLAN)).toBe(404);
  await changeAccount("anna", mortgage, { type: "savings" });
  expect(await call(POST, "anna", mortgage, PLAN)).toBe(404);
  expect(await plansOf("anna", mortgage)).toEqual([]);
});

it.each([
  ["no amount", { amount: "0.00" }],
  ["an amount that isn't one", { amount: "1e3" }],
  ["an end before its start", { lastDay: "2026-03-30" }],
  ["a rate without an end", { rate: "1.25" }],
  ["a day too far back", { firstDay: "0001-01-01" }],
  ["another interval", { every: "week" }],
])("refuses a plan with %s", async (_what, part) => {
  expect(await call(POST, "anna", mortgage, { ...PLAN, ...part })).toBe(400);
});
