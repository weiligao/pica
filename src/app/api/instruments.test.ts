import { asc } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { GET } from "@/app/api/cron/instruments/route";
import { wealthFor } from "@/server/accounts";
import { useDatabase } from "@/server/db/client";
import { documents, holdings, instruments, statements } from "@/server/db/schema";
import { holdingsOf } from "@/server/figures";
import { setClass } from "@/server/holdings";

// The daily job with a real database. ESMA's register is faked.

const register = vi.fn<typeof fetch>();
const statementId = crypto.randomUUID();
const [ETF, CERTIFICATE, UNLISTED] = ["IE00SAMPLE04", "CH0000000023", "CH0000000031"];

let local: Awaited<ReturnType<typeof createLocalDb>>;
let accountId: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  accountId = (await addSampleFamily(local.db)).beatPension;
  const documentId = crypto.randomUUID();
  const file = { onedriveId: "a", name: "a.pdf", folder: "a", status: "filed" } as const;
  await local.db.insert(documents).values({ id: documentId, ...file });
  const day = { kind: "holdings", firstDay: "2026-11-30", lastDay: "2026-11-30", closing: "100.00" } as const;
  await local.db.insert(statements).values({ id: statementId, accountId, documentId, ...day });
  const position = { statementId, name: "x", class: "other", currency: "CHF", isPriceInPercent: false } as const;
  await local.db.insert(holdings).values([
    { ...position, position: 0, isin: ETF, value: "50.00" },
    { ...position, position: 1, isin: ETF, value: "20.00" },
    { ...position, position: 2, isin: CERTIFICATE, value: "15.00" },
    { ...position, position: 3, isin: UNLISTED, value: "10.00" },
    { ...position, position: 4, isin: null, class: "cash", value: "5.00" },
  ]);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-04T17:30:00Z") });
  vi.stubEnv("CRON_SECRET", "made-up-secret");
  vi.stubGlobal("fetch", register.mockReset());
});

const answer = (codes: Record<string, string>) =>
  register.mockResolvedValueOnce(
    Response.json({ response: { docs: Object.entries(codes).map(([isin, cfi]) => ({ isin, gnr_cfi_code: cfi })) } }),
  );
async function run(authorization = "Bearer made-up-secret") {
  const response = await GET(new Request("https://pica.example/api/cron/instruments", { headers: { authorization } }));
  return { status: response.status, body: await response.json() };
}
/** What the register was asked for, in order. */
const asked = () =>
  register.mock.calls.map(([, init]) =>
    (init?.body as URLSearchParams)
      .get("q")
      ?.match(/[A-Z0-9]{12}/g)
      ?.sort(),
  );
const stored = () => local.db.select().from(instruments).orderBy(asc(instruments.isin));
const held = async () =>
  (await holdingsOf("anna", statementId)).map(({ isin, class: kind, isEtf }) => [isin, kind, isEtf]);

it("asks for each security once, and what it says counts more than Claude's suggestion", async () => {
  answer({ [ETF]: "CEOGES", [CERTIFICATE]: "EYAYFT" });
  expect(await run()).toEqual({ status: 200, body: { found: 2 } });
  expect(asked()).toEqual([[CERTIFICATE, UNLISTED, ETF]]);
  // In no address, which could be logged.
  expect(String(register.mock.calls[0]?.[0])).not.toContain(ETF);
  expect(await held()).toEqual([
    [ETF, "shares", true],
    [ETF, "shares", true],
    [CERTIFICATE, "other", false],
    [UNLISTED, "other", false],
    [null, "cash", false],
  ]);
  expect((await wealthFor("anna")).find(({ id }) => id === accountId)?.held).toContainEqual({
    class: "shares",
    value: "70.00",
  });
  expect((await run()).body).toEqual({ found: 0 });
  expect(register).toHaveBeenCalledTimes(1);
});

it("counts less than what somebody chose", async () => {
  const [first] = await holdingsOf("anna", statementId);
  await setClass("beat", first?.id ?? "", "mixed");
  answer({ [ETF]: "CEOGES" });
  await run();
  expect((await held())[0]).toEqual([ETF, "mixed", true]);
});

it("asks again after a month for what it didn't have", async () => {
  answer({ [ETF]: "CEOGES", [CERTIFICATE]: "EYAYFT" });
  await run();
  vi.setSystemTime(new Date("2027-02-04T17:30:00Z"));
  answer({ [UNLISTED]: "CIOIBS" });
  expect((await run()).body).toEqual({ found: 1 });
  expect(asked()[1]).toEqual([UNLISTED]);
  expect(await stored()).toContainEqual({ isin: UNLISTED, cfi: "CIOIBS", class: "bonds", lookedUpOn: "2027-02-04" });
});

it("leaves everything as it was if the register doesn't answer as expected, and asks again", async () => {
  register.mockResolvedValueOnce(new Response("", { status: 503 }));
  await expect(run()).rejects.toThrow("ESMA's register answered 503");
  register.mockResolvedValueOnce(new Response("<html></html>"));
  await expect(run()).rejects.toThrow("Not the expected answer");
  expect(await stored()).toEqual([]);
  answer({});
  expect((await run()).body).toEqual({ found: 0 });
  expect(await stored()).toHaveLength(3);
});

it("only answers Vercel", async () => {
  expect(await run("Bearer wrong")).toEqual({ status: 401, body: { error: "signed_out" } });
  expect(register).not.toHaveBeenCalled();
});
