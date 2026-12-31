import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { PATCH } from "@/app/api/accounts/[id]/route";
import { accountsFor } from "@/server/accounts";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";

// The route with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await local.db.execute(sql`TRUNCATE users, groups, banks, rate_limits CASCADE`);
  family = await addSampleFamily(local.db);
});

async function patch(userId: string | null, id: string, body: unknown, origin = "https://pica.example") {
  vi.mocked(sessionUser).mockResolvedValue(userId === null ? null : { id: userId, name: userId });
  const request = new Request("https://pica.example/api/accounts/x", {
    method: "PATCH",
    headers: { origin },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const response = await PATCH(request, { params: Promise.resolve({ id }) });
  return { status: response.status, body: await response.json() };
}
const joint = async () => (await accountsFor("anna")).find(({ id }) => id === family.accounts.joint);

it("changes only what is sent", async () => {
  const before = await joint();
  expect(await patch("beat", family.accounts.joint, { name: " Haushalt " })).toEqual({
    status: 200,
    body: { isVisible: true },
  });
  expect(await joint()).toEqual({ ...before, name: "Haushalt" });
});

it("says when somebody gave up an account they can't see anymore", async () => {
  await patch("anna", family.accounts.joint, { visibility: "private" });
  const answer = await patch("beat", family.accounts.joint, { holders: [family.people.anna] });
  expect(answer).toEqual({ status: 200, body: { isVisible: false } });
});

it("answers the same for an account they can't see as for none", async () => {
  const none = await patch("beat", crypto.randomUUID(), { name: "X" });
  expect(none).toEqual({ status: 404, body: { error: "not_found" } });
  expect(await patch("beat", family.accounts.annaPrivate, { name: "X" })).toEqual(none);
  expect(await patch("beat", "x", { name: "X" })).toEqual(none);
});

it("lets only its user and holders switch between shared and private", async () => {
  expect((await patch("beat", family.accounts.claraShared, { visibility: "private" })).status).toBe(403);
});

it.each([
  ["no JSON", "{"],
  ["an unknown type", { type: "gold" }],
  ["an empty name", { name: " " }],
  ["a long name", { name: "x".repeat(61) }],
  ["no holder", { holders: [] }],
  ["a field that can't be changed", { userId: "beat" }],
])("refuses %s", async (_, body) => {
  const before = await joint();
  expect((await patch("anna", family.accounts.joint, body)).status).toBe(400);
  expect(await joint()).toEqual(before);
});

it("refuses strangers and other sites", async () => {
  expect((await patch(null, family.accounts.joint, { name: "X" })).status).toBe(401);
  expect((await patch("anna", family.accounts.joint, { name: "X" }, "https://evil.example")).status).toBe(403);
});
