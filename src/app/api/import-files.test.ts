import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { DOCUMENTS, SAMPLE_NUMBER } from "../../../scripts/sample-documents.mjs";
import { POST as sendFile } from "@/app/api/import/files/route";
import { POST as open } from "@/app/api/import/open/route";
import { POST as upload } from "@/app/api/import/upload/route";
import { useDatabase } from "@/server/db/client";
import { documents, rateLimits, statements, uploads, users } from "@/server/db/schema";
import { startDryRun } from "@/server/import/dry-run";
import { registerTools } from "@/server/import/tools";

// Several readings, each in a file with its document, on one ticket. import.test.ts has what every statement shares.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  vi.useRealTimers();
  vi.stubEnv("IMPORT_KEY_HASH", "ab".repeat(32));
  vi.stubEnv("ACCOUNT_NUMBER_KEY", "made-up-key-for-account-numbers-in-tests");
  await emptyTables(local.client);
  await local.db.insert(users).values({ id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: "x" });
});

type Tool = (input: unknown) => Promise<{ content: { text: string }[] }>;
const tools = new Map<string, Tool>();
registerTools({
  registerTool: (name: string, _options: unknown, tool: Tool) => tools.set(name, tool),
} as unknown as Parameters<typeof registerTools>[0]);
const call = async (name: string, input: object = {}) =>
  JSON.parse((await tools.get(name)?.({ run: "import", ...input }))?.content[0]?.text ?? "null");

const payment = (date: string, amount: string, text: string) => ({ date, amount, text, payee: null, category: null });
const reading = (id: string, values: object) => ({
  tool: "submit_reading",
  file: { id: `file:///drive/${id}`, name: `${id}.pdf` },
  ...{ bank: "Musterbank", account_numbers: [SAMPLE_NUMBER], account_last_digits: null, account_type: "everyday" },
  ...{ currency: "CHF", holder_name: "Anna Muster", total_before_rounding: null },
  ...values,
});
const NOVEMBER = reading("november", {
  ...{ period_start: "2026-11-01", period_end: "2026-11-30", opening_balance: "1000.00", closing_balance: "4404.90" },
  payments: [
    payment("2026-11-05", "5250.50", "Salary Example Ltd"),
    payment("2026-11-12", "-1800.00", "Rent Sample Street"),
    payment("2026-11-20", "-45.60", "Corner Shop"),
  ],
});
const DECEMBER = reading("december", {
  ...{ period_start: "2026-12-01", period_end: "2026-12-31", opening_balance: "4404.90", closing_balance: "2604.90" },
  payments: [payment("2026-12-12", "-1800.00", "Rent Sample Street")],
});

const post = (route: typeof sendFile, ticket: string, body: BodyInit) =>
  route(
    new Request("https://pica.example/api/import/files", {
      method: "POST",
      headers: { authorization: `Bearer ${ticket}` },
      body,
    }),
  );
async function send(ticket: string, read: object | string, document: Buffer) {
  const form = new FormData();
  form.set("reading", new Blob([typeof read === "string" ? read : JSON.stringify(read)]), "reading.json");
  form.set("pdf", new Blob([new Uint8Array(document)]), "original.pdf");
  return (await post(sendFile, ticket, form)).json();
}

describe("several files on one ticket", () => {
  it("are checked and imported one by one, and a corrected one can come again", async () => {
    const { status, url, ticket } = await call("send_files");
    expect({ status, url }).toEqual({ status: "send", url: expect.stringMatching(/\/api\/import\/files$/) });
    expect(await send(ticket, { ...NOVEMBER, closing_balance: "4404.95" }, DOCUMENTS["good.pdf"])).toEqual({
      status: "read_again",
      problems: ["The opening balance and the payments don't add up to the closing balance."],
    });
    // Adds up, but is another document.
    expect(await send(ticket, NOVEMBER, DOCUMENTS["december.pdf"])).toMatchObject({ status: "read_again" });
    expect(await local.db.$count(documents)).toBe(0);

    const filed = await send(ticket, NOVEMBER, DOCUMENTS["good.pdf"]);
    expect(filed).toMatchObject({ status: "filed", folder: "Banks/Musterbank/Checking account 1234 CHF/2026" });
    expect(await send(ticket, DECEMBER, DOCUMENTS["december.pdf"])).toMatchObject({ status: "filed" });
    // Such as after an answer that got lost.
    expect(await send(ticket, NOVEMBER, DOCUMENTS["good.pdf"])).toEqual(filed);
    expect(await local.db.$count(statements)).toBe(2);
    // All of them count for the limit of the key.
    expect(await local.db.select({ count: rateLimits.count }).from(rateLimits)).toEqual([{ count: 5 }]);
  });

  it("say what is wrong with a reading that isn't in the right form", async () => {
    const { ticket } = await call("send_files");
    const problemsOf = async (read: object | string) => (await send(ticket, read, DOCUMENTS["good.pdf"])).problems;
    expect(await problemsOf("{")).toEqual(["The reading isn't valid JSON."]);
    expect(await problemsOf({ ...NOVEMBER, tool: "file_document" })).toEqual([expect.stringContaining("tool")]);
    expect(await problemsOf({ ...NOVEMBER, bank: undefined })).toEqual([expect.stringContaining("bank")]);
    expect((await post(sendFile, ticket, new FormData())).status).toBe(400);
    expect((await post(sendFile, ticket, "x")).status).toBe(400);
  });

  it("need their own kind of ticket, for an hour", async () => {
    const { ticket } = await call("send_files");
    expect((await post(upload, ticket, "x")).status).toBe(401);
    expect((await post(open, ticket, "x")).status).toBe(401);
    const { tool: _tool, ...november } = NOVEMBER;
    const single = await call("submit_reading", november);
    const opening = await call("open_protected");
    for (const other of [single.ticket, opening.ticket, "made-up"]) {
      expect((await post(sendFile, other, "x")).status).toBe(401);
    }
    expect(await local.db.$count(uploads)).toBe(3);
    vi.useFakeTimers({ now: Date.now() + 61 * 60_000, toFake: ["Date"] });
    expect((await post(sendFile, ticket, "x")).status).toBe(401);
  });

  it("stop when a dry run starts, and only leave a note in one", async () => {
    const real = await call("send_files");
    await startDryRun();
    expect(await send(real.ticket, NOVEMBER, DOCUMENTS["good.pdf"])).toMatchObject({ status: "stop" });
    const { run } = await call("find_inbox");
    const { ticket } = await call("send_files", { run });
    expect(await send(ticket, NOVEMBER, DOCUMENTS["good.pdf"])).toEqual({ status: "noted" });
    expect(await local.db.$count(documents)).toBe(0);
  });
});
