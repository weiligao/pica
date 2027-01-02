import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { addSampleFigures } from "../../../scripts/sample-figures";
import { DELETE, POST } from "@/app/api/accounts/[id]/deposit-terms/route";
import { changeAccount } from "@/server/accounts";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { deadlinesFor, depositEndsToConfirm, depositTermsOf } from "@/server/deadlines";
import { payments } from "@/server/db/schema";

// With a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
  family = await addSampleFamily(local.db);
  await addSampleFigures(local.db, family);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE time_deposit_terms, rate_limits`);
  await changeAccount("anna", family.beatSavings, { type: "time_deposit" });
});

async function call(route: typeof POST, userId: string | null, id: string, body?: object) {
  vi.mocked(sessionUser).mockResolvedValue(userId === null ? null : { id: userId, name: userId, isOwner: false });
  const request = new Request("https://pica.example/api/x", {
    method: body ? "POST" : "DELETE",
    headers: { origin: "https://pica.example" },
    body: body && JSON.stringify(body),
  });
  return (await route(request, { params: Promise.resolve({ id }) })).status;
}
const TERMS = { rate: "1.25", lastDay: "2027-02-28" };

it("finds what the family's accounts have to do by when", async () => {
  await call(POST, "beat", family.beatSavings, TERMS);
  const found = await deadlinesFor("anna", "2027-01-15");
  expect(found.map(({ kind, day, amount, account }) => [kind, day, amount, account.holder?.id])).toEqual([
    ["time_deposit", "2027-02-28", "12010.25", "beat"],
    ["planned", "2027-03-31", "2500.00", "anna"],
    ["repayment", "2027-06-30", "20000.00", "anna"],
    ["pillar_3a", "2027-12-31", null, "beat"],
    ["fixed_rate", "2030-03-31", null, "anna"],
  ]);
  expect(found.at(-1)?.statementId).not.toBeNull();
  // Anna retires in 2050, and nobody else has a plan.
  expect((await deadlinesFor("anna", "2051-01-15")).map(({ kind }) => kind)).toEqual(["pillar_3a"]);
});

it("anybody in the family types in, replaces and removes the terms of a time deposit", async () => {
  expect(await call(POST, "beat", family.beatSavings, TERMS)).toBe(200);
  expect(await call(POST, "anna", family.beatSavings, { ...TERMS, rate: null })).toBe(200);
  expect(await depositTermsOf("anna", family.beatSavings)).toMatchObject({
    terms: { rate: null, lastDay: TERMS.lastDay, statementId: null },
    isTyped: true,
  });
  expect(await call(DELETE, "beat", family.beatSavings)).toBe(200);
  expect(await call(DELETE, "beat", family.beatSavings)).toBe(404);
  expect(await depositTermsOf("anna", family.beatSavings)).toEqual({ terms: null, isTyped: false });
});

it("needs somebody signed in, a time deposit and terms that can be", async () => {
  expect(await call(POST, null, family.beatSavings, TERMS)).toBe(401);
  expect(await call(DELETE, null, family.beatSavings)).toBe(401);
  expect(await call(POST, "anna", family.everyday, TERMS)).toBe(404);
  for (const wrong of [{ rate: "0" }, { rate: "1,25" }, { lastDay: "2027-02-30" }, { lastDay: null }]) {
    expect(await call(POST, "anna", family.beatSavings, { ...TERMS, ...wrong })).toBe(400);
  }
});

it("suggests the end of a time deposit from the payment that opened it, until somebody confirms it", async () => {
  const today = "2026-12-15";
  const isOpening = eq(payments.text, "Bäckerei am Platz");
  const suggested = async (on = today) =>
    (await depositEndsToConfirm("anna", on)).map(({ account, lastDay }) => [account.id, lastDay]);
  expect(await suggested()).toEqual([]);

  await local.db.update(payments).set({ text: "Kto. …2468 Neuanlage Festgeld 18 Monate" }).where(isOpening);
  expect(await suggested()).toEqual([[family.beatSavings, "2027-06-18"]]);
  // Over, but the money is still there: nobody knows for how long.
  expect(await suggested("2027-06-19")).toEqual([]);
  expect((await deadlinesFor("anna", today)).map(({ kind }) => kind)).not.toContain("time_deposit");

  await call(POST, "beat", family.beatSavings, { rate: null, lastDay: "2027-06-18" });
  expect(await suggested()).toEqual([]);
  expect((await deadlinesFor("anna", today)).map(({ kind }) => kind)).toContain("time_deposit");
  await local.db.update(payments).set({ text: "Bäckerei am Platz" }).where(eq(payments.day, "2025-12-18"));
});
