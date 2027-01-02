import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { GET } from "@/app/api/cron/rates/route";
import { PATCH } from "@/app/api/profile/route";
import { sessionUser } from "@/server/auth/session";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";
import { useDatabase } from "@/server/db/client";
import { exchangeRates } from "@/server/db/schema";

// The routes with a real database. Who is signed in and the European Central Bank are faked.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

const bank = vi.fn<typeof fetch>();
let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  await addSampleFamily(local.db);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-04T16:30:00Z") });
  vi.stubEnv("CRON_SECRET", "made-up-secret");
  vi.stubGlobal("fetch", bank.mockReset());
});

/** The bank publishes these days, all with the same made-up rates. */
const publish = (...days: string[]) =>
  bank.mockResolvedValueOnce(
    new Response(
      days
        .map((day) => `<Cube time="${day}"><Cube currency="CHF" rate="0.95"/><Cube currency="USD" rate="1.25"/></Cube>`)
        .join(""),
    ),
  );
async function run(authorization = "Bearer made-up-secret") {
  const response = await GET(new Request("https://pica.example/api/cron/rates", { headers: { authorization } }));
  return { status: response.status, body: await response.json() };
}
const storedDays = async () =>
  (await local.db.selectDistinct({ day: exchangeRates.day }).from(exchangeRates).orderBy(asc(exchangeRates.day))).map(
    ({ day }) => day,
  );
const askedFor = () => bank.mock.calls.map(([url]) => String(url).split("/").at(-1));

it("starts with every day since April 1, 2005", async () => {
  publish("2027-01-04", "2005-04-04", "2005-04-01", "2005-03-31");
  expect(await run()).toEqual({ status: 200, body: { days: 3 } });
  expect(askedFor()).toEqual(["eurofxref-hist.xml"]);
  expect(await storedDays()).toEqual(["2005-04-01", "2005-04-04", "2027-01-04"]);
  expect(await latestRates()).toEqual({ day: "2027-01-04", perEuro: { CHF: "0.950000", USD: "1.250000" } });
});

it("stores years of rates at once", async () => {
  const currencies = Array.from(
    { length: 30 },
    (_, i) => `X${String.fromCharCode(65 + (i % 26), 65 + Math.floor(i / 26))}`,
  );
  const rates = currencies.map((currency) => `<Cube currency="${currency}" rate="1.5"/>`).join("");
  const days = Array.from({ length: 800 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
  bank.mockResolvedValueOnce(new Response(days.map((day) => `<Cube time="${day}">${rates}</Cube>`).join("")));
  expect((await run()).body).toEqual({ days: 800 });
  expect(await local.db.$count(exchangeRates)).toBe(24_000);
});

it("adds the earlier days if only later ones are stored, once", async () => {
  await local.db.insert(exchangeRates).values({ day: "2024-12-31", currency: "CHF", perEuro: "0.94" });
  publish("2027-01-04", "2024-12-31", "2024-12-30", "2005-04-01", "2005-03-31");
  expect((await run()).body).toEqual({ days: 3 });
  expect(await storedDays()).toEqual(["2005-04-01", "2024-12-30", "2024-12-31", "2027-01-04"]);
  // What is stored stays.
  const old = await local.db.select().from(exchangeRates).where(eq(exchangeRates.day, "2024-12-31"));
  expect(old.map(({ perEuro }) => perEuro)).toEqual(["0.940000"]);
  publish("2027-01-04");
  expect((await run()).body).toEqual({ days: 0 });
  expect(askedFor()).toEqual(["eurofxref-hist.xml", "eurofxref-hist-90d.xml"]);
});

it("then adds only what is new, also days it missed", async () => {
  publish("2026-12-29", "2005-04-01");
  await run();
  publish("2027-01-04", "2026-12-31", "2026-12-29", "2026-12-28");
  expect((await run()).body).toEqual({ days: 2 });
  expect(askedFor()).toEqual(["eurofxref-hist.xml", "eurofxref-hist-90d.xml"]);
  expect(await storedDays()).toEqual(["2005-04-01", "2026-12-29", "2026-12-31", "2027-01-04"]);
  // A weekend, or the same run twice.
  publish("2027-01-04");
  expect((await run()).body).toEqual({ days: 0 });
});

it("takes the long file again after a gap the short one may not cover", async () => {
  publish("2026-10-01", "2005-04-01");
  await run();
  publish("2027-01-04", "2026-10-02");
  expect((await run()).body).toEqual({ days: 2 });
  expect(askedFor()).toEqual(["eurofxref-hist.xml", "eurofxref-hist.xml"]);
});

it("leaves the rates as they were if the bank doesn't answer as expected", async () => {
  publish("2027-01-04");
  await run();
  bank.mockResolvedValueOnce(new Response("", { status: 503 }));
  await expect(run()).rejects.toThrow("The European Central Bank answered 503");
  bank.mockResolvedValueOnce(new Response("<html></html>"));
  await expect(run()).rejects.toThrow("Not the expected exchange rates");
  expect(await storedDays()).toEqual(["2027-01-04"]);
});

it("only answers Vercel, and nobody without a secret", async () => {
  const refused = { status: 401, body: { error: "signed_out" } };
  expect(await run("Bearer wrong")).toEqual(refused);
  expect(await run("")).toEqual(refused);
  vi.stubEnv("CRON_SECRET", "");
  expect(await run("Bearer ")).toEqual(refused);
  expect(await run("Bearer undefined")).toEqual(refused);
  expect(bank).not.toHaveBeenCalled();
});

async function choose(userId: string | null, body: unknown) {
  vi.mocked(sessionUser).mockResolvedValue(userId === null ? null : { id: userId, name: userId, isOwner: false });
  const request = new Request("https://pica.example/api/profile", {
    method: "PATCH",
    headers: { origin: "https://pica.example" },
    body: JSON.stringify(body),
  });
  return (await PATCH(request, undefined)).status;
}

it("lets each person choose the currency of totals, CHF unless they do", async () => {
  expect(await latestRates()).toBeNull();
  expect(await choose("beat", { totalsCurrency: "EUR" })).toBe(200);
  expect(await totalsCurrencyOf("beat")).toBe("EUR");
  expect(await totalsCurrencyOf("anna")).toBe("CHF");
});

it.each([
  ["beat", { totalsCurrency: "USD" }, 400],
  ["beat", {}, 400],
  ["beat", { totalsCurrency: "EUR", isOwner: true }, 400],
  [null, { totalsCurrency: "EUR" }, 401],
])("refuses %s %j", async (userId, body, status) => {
  expect(await choose(userId, body)).toBe(status);
  expect(await totalsCurrencyOf("beat")).toBe("CHF");
});
