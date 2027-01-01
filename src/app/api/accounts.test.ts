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
  await local.db.execute(sql`TRUNCATE users, banks, rate_limits CASCADE`);
  family = await addSampleFamily(local.db);
});

async function patch(userId: string | null, id: string, body: unknown, origin = "https://pica.example") {
  vi.mocked(sessionUser).mockResolvedValue(
    userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
  );
  const request = new Request("https://pica.example/api/accounts/x", {
    method: "PATCH",
    headers: { origin },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const response = await PATCH(request, { params: Promise.resolve({ id }) });
  return { status: response.status, body: await response.json() };
}
const everyday = async () => (await accountsFor("anna")).find(({ id }) => id === family.everyday);

it("changes only what is sent", async () => {
  const before = await everyday();
  expect(await patch("anna", family.everyday, { name: " Haushalt " })).toEqual({ status: 200, body: {} });
  expect(await everyday()).toEqual({ ...before, name: "Haushalt" });
});

it("saves the website of its bank", async () => {
  const website = "https://login.musterbank.example/de";
  expect((await patch("beat", family.everyday, { website })).status).toBe(200);
  expect((await everyday())?.website).toBe(website);
});

it("finds no unknown account", async () => {
  for (const id of [crypto.randomUUID(), "x"]) {
    expect(await patch("anna", id, { name: "X" })).toEqual({ status: 404, body: { error: "not_found" } });
  }
});

it("is for everybody in the family, also for somebody else's account", async () => {
  expect((await patch("beat", family.everyday, { name: "X" })).status).toBe(200);
  expect((await everyday())?.name).toBe("X");
});

it.each([
  ["no JSON", "{"],
  ["an unknown type", { type: "gold" }],
  ["an empty name", { name: " " }],
  ["a long name", { name: "x".repeat(61) }],
  ["an empty holder", { holder: "" }],
  ["an unknown holder", { holder: "nobody" }],
  ["a website without https", { website: "http://musterbank.example/" }],
  ["a website that runs code", { website: "javascript:alert(1)" }],
  ["an incomplete website", { website: "musterbank.example" }],
  ["a field that can't be changed", { userId: "beat" }],
])("refuses %s", async (_, body) => {
  const before = await everyday();
  expect((await patch("anna", family.everyday, body)).status).toBe(400);
  expect(await everyday()).toEqual(before);
});

it("refuses strangers and other sites", async () => {
  expect((await patch(null, family.everyday, { name: "X" })).status).toBe(401);
  expect((await patch("anna", family.everyday, { name: "X" }, "https://evil.example")).status).toBe(403);
});
