import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { DOCUMENTS, pdf, SAMPLE_NUMBER, SAMPLE_PASSWORD } from "../../../scripts/sample-documents.mjs";
import { POST as open } from "@/app/api/import/open/route";
import { POST as upload } from "@/app/api/import/upload/route";
import { DELETE as remove } from "@/app/api/pdf-passwords/[id]/route";
import { POST as save } from "@/app/api/pdf-passwords/route";
import { MAX_PASSWORDS } from "@/lib/pdf-passwords";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { documents, dryRuns, pdfPasswords, rateLimits, uploads, users } from "@/server/db/schema";
import { pdfPasswordsFor } from "@/server/import/pdf-passwords";
import { registerTools } from "@/server/import/tools";

vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  vi.stubEnv("IMPORT_KEY_HASH", "ab".repeat(32));
  vi.stubEnv("ACCOUNT_NUMBER_KEY", "made-up-key-for-account-numbers-in-tests");
  vi.stubEnv("PDF_PASSWORD_KEY", "cd".repeat(32));
  await emptyTables(local.client);
  await local.db.insert(users).values([
    { id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: "x" },
    { id: "beat", name: "Beat", recoveryCodeHash: "y" },
  ]);
  vi.mocked(sessionUser).mockResolvedValue({ id: "beat", name: "Beat", isOwner: false });
});

type Tool = (input: unknown) => Promise<{ content: { text: string }[] }>;
const tools = new Map<string, Tool>();
registerTools({
  registerTool: (name: string, _options: unknown, tool: Tool) => tools.set(name, tool),
} as unknown as Parameters<typeof registerTools>[0]);
const call = async (name: string, input: object = {}) =>
  JSON.parse((await tools.get(name)?.({ run: "import", ...input }))?.content[0]?.text ?? "null");

const SITE = "https://pica.example";
const request = (method: string, body?: object) =>
  new Request(`${SITE}/api/pdf-passwords`, { method, headers: { origin: SITE }, body: body && JSON.stringify(body) });
const saved = (password: string, label = "Musterbank") => save(request("POST", { label, password }), {});
const sendTo = (route: typeof open, ticket: string, document: Buffer) =>
  route(
    new Request(SITE, {
      method: "POST",
      headers: { authorization: `Bearer ${ticket}` },
      body: new Uint8Array(document),
    }),
  );
const opened = async (document: Buffer) => (await sendTo(open, (await call("open_protected")).ticket, document)).json();

const LOCKED = DOCUMENTS["locked.pdf"];
const READING = {
  file: { id: "file:///drive/locked", name: "locked.pdf" },
  bank: "Musterbank",
  account_numbers: [SAMPLE_NUMBER],
  account_last_digits: null,
  account_type: "everyday",
  currency: "CHF",
  holder_name: "Anna Muster",
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  opening_balance: "1000.00",
  total_before_rounding: null,
  closing_balance: "4404.90",
  payments: [
    { date: "2026-11-05", amount: "5250.50", text: "Salary", payee: null, category: null },
    { date: "2026-11-12", amount: "-1800.00", text: "Rent", payee: null, category: null },
    { date: "2026-11-20", amount: "-45.60", text: "Corner Shop", payee: null, category: null },
  ],
};

it("opens a protected statement for Claude, and imports it", async () => {
  expect((await saved("another")).status).toBe(200);
  expect((await saved(SAMPLE_PASSWORD)).status).toBe(200);
  const answer = await opened(LOCKED);
  expect(answer).toMatchObject({ status: "opened", text: expect.stringContaining("Closing balance 4'404.90") });
  expect(JSON.stringify(answer)).not.toContain(SAMPLE_PASSWORD);
  expect(await local.db.$count(documents)).toBe(0);

  const { ticket } = await call("submit_reading", READING);
  expect(await (await sendTo(upload, ticket, LOCKED)).json()).toMatchObject({ status: "filed" });
});

it("says what to do with a file it can't open or read", async () => {
  expect(await opened(LOCKED)).toMatchObject({ status: "locked" });
  await saved(SAMPLE_PASSWORD);
  expect(await opened(pdf([], { password: SAMPLE_PASSWORD }))).toMatchObject({ status: "scan" });
  expect(await opened(DOCUMENTS["broken.pdf"])).toMatchObject({ status: "unreadable" });
});

it("takes a ticket once, and only for what it was given", async () => {
  const { ticket } = await call("open_protected");
  expect((await sendTo(upload, ticket, LOCKED)).status).toBe(401);
  expect((await sendTo(open, ticket, LOCKED)).status).toBe(200);
  expect((await sendTo(open, ticket, LOCKED)).status).toBe(401);
  const reading = await call("submit_reading", READING);
  expect((await sendTo(open, reading.ticket, LOCKED)).status).toBe(401);
  expect(await local.db.$count(uploads)).toBe(1);
});

it("opens nothing if a dry run has started since, and opens files in one", async () => {
  await saved(SAMPLE_PASSWORD);
  const { ticket } = await call("open_protected");
  const [dryRun] = await local.db.insert(dryRuns).values({}).returning();
  expect(await (await sendTo(open, ticket, LOCKED)).json()).toMatchObject({ status: "stop" });
  const inDryRun = await call("open_protected", { run: dryRun?.id });
  expect(await (await sendTo(open, inDryRun.ticket, LOCKED)).json()).toMatchObject({ status: "opened" });
});

it("keeps a password encrypted, and never tells it", async () => {
  await saved(SAMPLE_PASSWORD);
  await saved(SAMPLE_PASSWORD);
  const [one, two] = await local.db.select().from(pdfPasswords);
  expect(Buffer.from(one?.secret ?? "", "base64").includes(SAMPLE_PASSWORD)).toBe(false);
  expect(one?.secret).not.toBe(two?.secret);
  expect(await pdfPasswordsFor("anna")).toEqual(
    [one, two].map((row) => ({ id: row?.id, label: "Musterbank", isUsable: true })),
  );
});

it("says which can't be used anymore after the key was replaced, and still opens files with the others", async () => {
  await saved(SAMPLE_PASSWORD, "A");
  vi.stubEnv("PDF_PASSWORD_KEY", "ef".repeat(32));
  expect(await opened(LOCKED)).toMatchObject({ status: "locked" });
  await saved(SAMPLE_PASSWORD, "B");
  expect((await pdfPasswordsFor("anna")).map(({ label, isUsable }) => [label, isUsable])).toEqual([
    ["A", false],
    ["B", true],
  ]);
  expect(await opened(LOCKED)).toMatchObject({ status: "opened" });
});

it("removes one, and refuses what it can't save", async () => {
  await saved(SAMPLE_PASSWORD);
  const [{ id } = { id: "" }] = await pdfPasswordsFor("beat");
  const removed = () => remove(request("DELETE"), { params: Promise.resolve({ id }) });
  expect((await removed()).status).toBe(200);
  expect((await removed()).status).toBe(404);
  expect(await opened(LOCKED)).toMatchObject({ status: "locked" });

  expect((await saved("")).status).toBe(400);
  for (let i = 0; i < MAX_PASSWORDS; i++) {
    await saved("x");
  }
  await local.db.delete(rateLimits);
  expect((await saved("x")).status).toBe(409);
  await local.db.delete(pdfPasswords);
  vi.stubEnv("PDF_PASSWORD_KEY", "");
  expect((await saved("x")).status).toBe(409);
  expect(await opened(LOCKED)).toMatchObject({ status: "locked" });
});
