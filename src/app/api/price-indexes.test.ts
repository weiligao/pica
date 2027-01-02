import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { GET } from "@/app/api/cron/price-indexes/route";
import { useDatabase } from "@/server/db/client";
import { priceIndexes } from "@/server/db/schema";
import { indexChanges } from "@/server/price-indexes";

// The route with a real database. The statistical offices are faked, with made-up values.
const offices = vi.fn<typeof fetch>();
let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T18:30:00Z") });
  vi.stubEnv("CRON_SECRET", "made-up-secret");
  vi.stubGlobal("fetch", offices.mockReset());
  swiss = { "06.1914=100": { 20201201: 1000, 20261101: 1100.5 }, "12.2020=100": { 20201201: 100, 20261101: 110 } };
  german = ["2022-03,106.0,", "2026-11,125.9,"];
  offices.mockImplementation((url) => Promise.resolve(answer(String(url))));
});

let swiss: Record<string, Record<string, number>>;
let german: string[];
const LATEST = "/assets/42/master";
function answer(url: string) {
  if (url.includes("bundesbank")) {
    return new Response(["\uFEFF,KEY,KEY_FLAGS", "unit,2020=100,", "last update,2026-12-10,", ...german].join("\r\n"));
  }
  const series = Object.entries({ ...swiss, "Ewige Reihe": { 20261101: 1100.4 } }).map(([basis, values]) => ({
    basis,
    values: Object.entries(values).map(([day, indexValue]) => ({ indexDate: Number(day), indexValue })),
  }));
  return Response.json(url.endsWith(LATEST) ? { monthlySeries: series } : { data: [{ ids: { damId: 42 } }] });
}

async function run(authorization = "Bearer made-up-secret") {
  const response = await GET(new Request("https://pica.example/api/cron/x", { headers: { authorization } }));
  return { status: response.status, body: await response.json() };
}
const change = async (country: "CH" | "DE", indexMonth: string) => {
  const rent = { propertyId: "flat", net: "1.00", additionalCosts: null, indexMonth };
  return Object.values(await indexChanges([{ rents: [rent] }], [{ id: "flat", country }]))[0];
};

it("stores both indexes, and compares on the base in use at the time", async () => {
  expect(await run()).toEqual({ status: 200, body: { updated: ["CH", "DE"] } });
  expect(await change("CH", "2020-12")).toEqual({
    ...{ base: "2020-12", from: { month: "2020-12", value: "100.0" }, to: { month: "2026-11", value: "110.0" } },
  });
  expect(await change("DE", "2022-03")).toEqual({
    ...{ base: "2020", from: { month: "2022-03", value: "106.0" }, to: { month: "2026-11", value: "125.9" } },
  });
  expect(await change("DE", "2022-04")).toBeNull();
});

it("asks again only once a month is over, and adds what is new", async () => {
  await run();
  offices.mockClear();
  expect(await run()).toEqual({ status: 200, body: { updated: [] } });
  expect(offices).not.toHaveBeenCalled();
  vi.setSystemTime("2027-01-10T18:30:00Z");
  german.push("2026-12,126.0,");
  expect(await run()).toEqual({ status: 200, body: { updated: ["DE"] } });
  expect((await change("DE", "2022-03"))?.to).toEqual({ month: "2026-12", value: "126.0" });
});

it("stores nothing of a file that isn't as expected, but still the other index", async () => {
  german = ["2022-03,106.0,", "2026-11,.,"];
  await expect(run()).rejects.toThrow("Not the expected price index");
  expect(await local.db.selectDistinct({ country: priceIndexes.country }).from(priceIndexes)).toEqual([
    { country: "CH" },
  ]);
});

it("lets only Vercel start it", async () => {
  expect((await run("Bearer wrong")).status).toBe(401);
  expect(offices).not.toHaveBeenCalled();
});
