import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { DOCUMENTS, SAMPLE_NUMBER, statement } from "../../../scripts/sample-documents.mjs";
import { DELETE as end, GET as look, POST as start } from "@/app/api/dry-run/route";
import { PATCH as saveFolders } from "@/app/api/import-folders/route";
import { POST as upload } from "@/app/api/import/upload/route";
import { anonymousSummary } from "@/lib/dry-run";
import type { StatementReading } from "@/lib/import/statement";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { documents, dryRunFiles, dryRuns, uploads, users } from "@/server/db/schema";
import { currentDryRun, dropOldDryRunFiles, dryRunReport } from "@/server/import/dry-run";
import { registerTools } from "@/server/import/tools";

// The whole import as Claude uses it, while a dry run is on.

vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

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
  signIn("anna");
});

const signIn = (userId: string) =>
  vi.mocked(sessionUser).mockResolvedValue({ id: userId, name: userId, isOwner: userId === "anna" });
const change = (route: typeof start) =>
  route(
    new Request("https://pica.example/api/dry-run", { method: "POST", headers: { origin: "https://pica.example" } }),
    {},
  );

const save = (folders: object) =>
  saveFolders(
    new Request("https://pica.example/api/import-folders", {
      method: "PATCH",
      headers: { origin: "https://pica.example" },
      body: JSON.stringify(folders),
    }),
    {},
  );

type Tool = (input: unknown) => Promise<{ content: { text: string }[] }>;
const tools = new Map<string, Tool>();
registerTools({
  registerTool: (name: string, _options: unknown, tool: Tool) => tools.set(name, tool),
} as unknown as Parameters<typeof registerTools>[0]);
const call = async (name: string, input: object) =>
  JSON.parse((await tools.get(name)?.(input))?.content[0]?.text ?? "null");

const file = (id: string) => ({ id: `file:///drive/${id}`, name: `${id}.pdf` });
const checkInbox = async (...ids: string[]) => {
  const { run } = await call("find_inbox", {});
  return call("check_inbox", { run, files: ids.map(file) });
};
const NOVEMBER: Omit<StatementReading, "file"> = {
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
    { date: "2026-11-05", amount: "5250.50", text: "Salary Example Ltd", payee: null, category: "income" },
    { date: "2026-11-12", amount: "-1800.00", text: "Rent Sample Street", payee: null, category: null },
    { date: "2026-11-20", amount: "-45.60", text: "Corner Shop", payee: null, category: null },
  ],
};
const DECEMBER: typeof NOVEMBER = {
  ...NOVEMBER,
  period_start: "2026-12-01",
  period_end: "2026-12-31",
  opening_balance: "4404.90",
  closing_balance: "2604.90",
  payments: [{ date: "2026-12-12", amount: "-1800.00", text: "Rent Sample Street", payee: null, category: null }],
};
const send = async (ticket: string, document: Buffer) => {
  const response = await upload(
    new Request("https://pica.example/api/import/upload", {
      method: "POST",
      headers: { authorization: `Bearer ${ticket}` },
      body: new Uint8Array(document),
    }),
  );
  return { httpStatus: response.status, ...(await response.json()) };
};
async function bring(run: string, id: string, reading: typeof NOVEMBER, document: Buffer) {
  const answer = await call("submit_reading", { run, file: file(id), ...reading });
  return answer.status === "upload" ? send(answer.ticket, document) : answer;
}
const LETTER = {
  kind: "letter",
  title: "Mitteilung",
  sender: "Musterbank",
  is_bank: true,
  date: "2026-11-30",
  account_number: null,
  currency: null,
};

/** Everything in the database but what a dry run notes. */
async function everythingElse() {
  const { rows } = await local.client.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE 'dry_run%' AND tablename <> 'rate_limits' ORDER BY 1",
  );
  return Promise.all(
    rows.map(async ({ name }) => [name, (await local.client.query(`SELECT * FROM "${name}"`)).rows] as const),
  );
}
const reportOf = async () => dryRunReport((await currentDryRun())?.id ?? "");

describe("a dry run", () => {
  it("judges statements that build on each other like the real import, and leaves no trace", async () => {
    const before = await everythingElse();
    await change(start);
    const { run, message, read, files } = await checkInbox(
      "december",
      "november",
      "copy",
      "letter",
      "overview",
      "later",
    );
    expect(message).toMatch(/dry run.*\/import$/);
    expect({ read, files }).toEqual({ read: 6, files: [] });
    const noted = { httpStatus: 200, status: "noted" };
    expect(await bring(run, "november", NOVEMBER, DOCUMENTS["good.pdf"])).toEqual(noted);
    expect(await bring(run, "december", DECEMBER, DOCUMENTS["december.pdf"])).toEqual(noted);
    expect(await bring(run, "copy", NOVEMBER, DOCUMENTS["good.pdf"])).toEqual(noted);
    expect(await call("file_document", { run, file: file("letter"), ...LETTER })).toEqual({ status: "noted" });
    const aside = { file: file("overview"), reason: "several_accounts", title: "Vermögensausweis" };
    expect(await call("set_aside", { run, ...aside })).toEqual({ status: "noted" });

    const report = await reportOf();
    const folder = "Banks/Musterbank/Checking account 1234 CHF/2026";
    expect(report.files.map(({ name, judged }) => [name, judged])).toEqual([
      [
        "november.pdf",
        {
          status: "filed",
          name: "2026-11-30 Musterbank Checking account 1234 CHF Account statement.pdf",
          folder,
          questions: ["new_account"],
          reason: null,
        },
      ],
      [
        "december.pdf",
        {
          status: "filed",
          name: "2026-12-31 Musterbank Checking account 1234 CHF Account statement.pdf",
          folder,
          questions: [],
          reason: null,
        },
      ],
      ["copy.pdf", { status: "duplicate", name: "copy.pdf", folder: "Duplicates", questions: [], reason: null }],
      ["letter.pdf", expect.objectContaining({ status: "filed", folder: "Banks/Musterbank/Documents/2026" })],
      ["overview.pdf", expect.objectContaining({ status: "pending", reason: "several_accounts" })],
      ["later.pdf", null],
    ]);
    expect(report.files[0]?.outcome).toMatchObject({ kind: "statement", count: 3 });
    expect(await everythingElse()).toEqual(before);

    await change(end);
    expect(await local.db.$count(dryRunFiles)).toBe(0);
    const real = await checkInbox("november");
    expect(real).toEqual({ run: "import", read: 1, files: [] });
    expect(await bring(real.run, "november", NOVEMBER, DOCUMENTS["good.pdf"])).toMatchObject({
      status: "filed",
      folder,
    });
  });

  it("compares with what is stored, and says why something would wait or is there already", async () => {
    await bring("import", "november", NOVEMBER, DOCUMENTS["good.pdf"]);
    await change(start);
    const { run, files } = await checkInbox("november", "differs");
    expect(files[0]).toEqual({ id: file("november").id, status: "noted" });
    const reading = { ...NOVEMBER, opening_balance: "2000.00", closing_balance: "5404.90" };
    await bring(run, "differs", reading, statement({ opening: "2'000.00", closing: "5'404.90" }));
    const { files: tried } = await reportOf();
    expect(tried.find(({ name }) => name === "november.pdf")).toMatchObject({ isKnown: true, judged: null });
    expect(tried.find(({ name }) => name === "differs.pdf")?.judged).toMatchObject({
      status: "pending",
      reason: "same_period_differs",
    });
    expect(await local.db.$count(documents)).toBe(1);
  });

  it("keeps no payment, name or full number, and gives a summary without anything private", async () => {
    await change(start);
    const { run } = await checkInbox("november");
    const wrong = { ...NOVEMBER, closing_balance: "4404.95" };
    expect(await bring(run, "november", wrong, DOCUMENTS["good.pdf"])).toMatchObject({ status: "read_again" });
    await bring(run, "november", NOVEMBER, DOCUMENTS["good.pdf"]);
    const kept = JSON.stringify(await local.db.select().from(dryRunFiles));
    expect(kept).toContain("4404.90");
    // Random IDs contain shorter numbers by chance.
    expect(kept).not.toMatch(/Salary|Corner|Anna|5250\.50|0{10}|0000 0000/);
    expect(await local.db.$count(uploads)).toBe(0);
    expect(anonymousSummary((await reportOf()).files)).toBe(
      "1. movements, everyday, 3 entries: filed; questions new_account; read again: The opening balance and the payments don't add up to the closing balance.",
    );
  });

  it("refuses whatever began before it started or ended", async () => {
    const begun = await call("submit_reading", { run: "import", file: file("november"), ...NOVEMBER });
    await change(start);
    expect(await send(begun.ticket, DOCUMENTS["good.pdf"])).toMatchObject({ status: "stop" });
    expect(await bring("import", "november", NOVEMBER, DOCUMENTS["good.pdf"])).toMatchObject({ status: "stop" });
    const { run } = await checkInbox("november");
    const tried = await call("submit_reading", { run, file: file("november"), ...NOVEMBER });
    const move = { file: file("november"), folder: "Duplicates" };
    expect(await call("confirm_move", { run, moved: [move] })).toMatchObject({ status: "stop" });
    await change(end);
    expect(await send(tried.ticket, DOCUMENTS["good.pdf"])).toMatchObject({ httpStatus: 401 });
    expect(await bring(run, "november", NOVEMBER, DOCUMENTS["good.pdf"])).toMatchObject({ status: "stop" });
    expect(await local.db.$count(documents)).toBe(0);
  });

  it("shows a file whose import would fail, and goes on with the next", async () => {
    await change(start);
    const { run } = await checkInbox();
    // Alike in all digits a folder's name can have, which the real import can't handle.
    for (const digit of ["1", "2", "3", "4"]) {
      const number = `CH00 0000 0000 ${digit}000 0123 4`;
      await bring(run, digit, { ...NOVEMBER, account_numbers: [number] }, statement({ number }));
    }
    await call("file_document", { run, file: file("letter"), ...LETTER });
    const { files } = await reportOf();
    expect(files.map(({ judged }) => judged?.status)).toEqual(["filed", "filed", "filed", undefined, "filed"]);
    expect(anonymousSummary(files)).toContain("4. movements, everyday, 3 entries: failed");
  });

  it("is started and ended only by the owner", async () => {
    signIn("beat");
    expect((await change(start)).status).toBe(403);
    expect(await currentDryRun()).toBeNull();
    signIn("anna");
    await change(start);
    await change(start);
    expect(await local.db.$count(dryRuns)).toBe(1);
    signIn("beat");
    expect((await change(end)).status).toBe(403);
    expect(await currentDryRun()).not.toBeNull();
  });

  it("can have a folder of its own, whose files never count in a real import", async () => {
    await save({ folder: "/Familie/Finanzen/Inbox", dryRunFolder: "Kopien/" });
    const real = await call("find_inbox", {});
    expect(real).toMatchObject({ run: "import", finances: "Familie/Finanzen", inbox: "Familie/Finanzen/Inbox" });
    await change(start);
    const tried = await call("find_inbox", {});
    expect(tried).toMatchObject({ run: (await currentDryRun())?.id, finances: "Kopien", inbox: "Kopien/Inbox" });
    expect((await call("check_inbox", { run: real.run, files: [file("a")] })).status).toBe("stop");
    await change(end);
    expect((await call("check_inbox", { run: tried.run, files: [file("a")] })).status).toBe("stop");

    await save({ folder: "Finanzen", dryRunFolder: null });
    await change(start);
    expect((await call("find_inbox", {})).inbox).toBe("Finanzen/Inbox");
  });

  it("takes folders only from the owner, and only paths", async () => {
    const good = { folder: "Finanzen", dryRunFolder: null };
    signIn("beat");
    expect((await save(good)).status).toBe(403);
    signIn("anna");
    for (const wrong of [{}, { folder: "../a", dryRunFolder: null }, { ...good, more: 1 }]) {
      expect((await save(wrong)).status).toBe(400);
    }
    expect((await call("find_inbox", {})).inbox).toBeUndefined();
    expect((await save(good)).status).toBe(200);
    expect((await call("find_inbox", {})).inbox).toBe("Finanzen/Inbox");
  });

  it("tells only the owner when there is something new", async () => {
    const version = async () => {
      const response = await look(new Request("https://pica.example/api/dry-run"));
      return ((await response.json()) as { version: string | null }).version;
    };
    expect(await version()).toBeNull();
    await change(start);
    const seen = [await version()];
    const { run } = await checkInbox("a", "b");
    seen.push(await version());
    await call("set_aside", { run, file: file("a"), reason: "scan", title: null });
    seen.push(await version());
    expect(new Set(seen).size).toBe(3);
    expect(await version()).toBe(seen[2]);
    signIn("beat");
    expect((await look(new Request("https://pica.example/api/dry-run"))).status).toBe(403);
    vi.mocked(sessionUser).mockResolvedValue(null);
    expect((await look(new Request("https://pica.example/api/dry-run"))).status).toBe(401);
  });

  it("forgets its files after 7 days, but stays on", async () => {
    await dropOldDryRunFiles();
    await change(start);
    await checkInbox("old", "new");
    const weekAgo = new Date(Date.now() - 7 * 86_400_000 - 1000);
    await local.db.update(dryRunFiles).set({ createdAt: weekAgo }).where(eq(dryRunFiles.name, "old.pdf"));
    await dropOldDryRunFiles();
    expect((await reportOf()).files.map(({ name }) => name)).toEqual(["new.pdf"]);
    expect(await currentDryRun()).not.toBeNull();
  });
});
