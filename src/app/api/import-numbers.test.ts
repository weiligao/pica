import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { statement } from "../../../scripts/sample-documents.mjs";
import { POST as sendFile } from "@/app/api/import/files/route";
import { POST as sendAgain } from "@/app/api/import/numbers/route";
import { useDatabase } from "@/server/db/client";
import { accountNumbers, documents, paymentNumbers, payments, users } from "@/server/db/schema";
import { markOf } from "@/server/import/account-number";
import { startDryRun } from "@/server/import/dry-run";
import { registerTools } from "@/server/import/tools";

// What an import keeps of the numbers of payments. Finding them: src/lib/import/payment-numbers.test.ts.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  vi.stubEnv("IMPORT_KEY_HASH", "ab".repeat(32));
  vi.stubEnv("ACCOUNT_NUMBER_KEY", "made-up-key-for-account-numbers-in-tests");
  await emptyTables(local.client);
  await local.db.insert(users).values({ id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: "x" });
});

/** With its check digits, worked out here: a complete number doesn't belong in the repository. */
function iban(country: string, rest: string): string {
  const digits = [...`${rest}${country}00`].map((character) => parseInt(character, 36)).join("");
  return country + String(98 - Number(BigInt(digits) % BigInt(97))).padStart(2, "0") + rest;
}
const FRANCS = iban("CH", "00000000000005679");
const EUROS = iban("DE", "500105170000012345");

type Tool = (input: unknown) => Promise<{ content: { text: string }[] }>;
const tools = new Map<string, Tool>();
registerTools({
  registerTool: (name: string, _options: unknown, tool: Tool) => tools.set(name, tool),
} as unknown as Parameters<typeof registerTools>[0]);
const call = async (name: string, input: object = {}) =>
  JSON.parse((await tools.get(name)?.({ run: "import", ...input }))?.content[0]?.text ?? "null");

const file = (id: string) => ({ id: `file:///drive/${id}`, name: `${id}.pdf` });
/** A statement with one payment to another account, as a document and as Claude reads it. */
function withTransfer(id: string, own: string, currency: string, other: string, amount: string) {
  const text = `Transfer to savings IBAN ${other}`;
  const closing = (1000 + Number(amount)).toFixed(2);
  return {
    reading: {
      ...{ tool: "submit_reading", file: file(id), bank: "Musterbank", account_numbers: [own] },
      ...{ account_last_digits: null, account_type: "everyday", currency, holder_name: "Anna Muster" },
      ...{ period_start: "2026-11-01", period_end: "2026-11-30", opening_balance: "1000.00" },
      ...{ total_before_rounding: null, closing_balance: closing },
      payments: [{ date: "2026-11-05", amount, text, payee: null, category: "own_transfer" }],
    },
    document: statement({
      ...{ title: "Account", number: own, opening: "1000.00", closing },
      payments: [["2026-11-05", text, amount]],
    }),
  };
}
const FROM_FRANCS = withTransfer("francs", FRANCS, "CHF", EUROS, "-100.00");
const TO_EUROS = withTransfer("euros", EUROS, "EUR", FRANCS, "95.00");

const post = async (route: typeof sendFile, ticket: string, body: BodyInit) => {
  const headers = { authorization: `Bearer ${ticket}` };
  return route(new Request("https://pica.example/api/import", { method: "POST", headers, body }));
};
async function importOne({ reading, document }: typeof FROM_FRANCS) {
  const { ticket } = await call("send_files");
  const form = new FormData();
  form.set("reading", JSON.stringify(reading));
  form.set("pdf", new Blob([new Uint8Array(document)]), "original.pdf");
  expect(await (await post(sendFile, ticket, form)).json()).toMatchObject({ status: "filed" });
}
const again = async (ticket: string, document: Buffer) =>
  (await post(sendAgain, ticket, new Uint8Array(document))).json();
const kept = () => local.db.select().from(paymentNumbers);

/** As a statement is that was imported before Pica kept any. */
async function forget() {
  await local.db.delete(paymentNumbers);
  await local.db.update(accountNumbers).set({ iban: null });
  await local.db.update(documents).set({ hasNumbers: false });
}

describe("an import", () => {
  it("keeps only a hash of the other account, the same as that account has in any currency", async () => {
    await importOne(FROM_FRANCS);
    await importOne(TO_EUROS);
    const ofPayments = await local.db
      .select({ amount: payments.amount, text: payments.text, kind: paymentNumbers.kind, iban: accountNumbers.iban })
      .from(payments)
      .innerJoin(paymentNumbers, eq(paymentNumbers.paymentId, payments.id))
      .innerJoin(accountNumbers, eq(accountNumbers.iban, paymentNumbers.fingerprint))
      .orderBy(payments.amount);
    expect(ofPayments).toEqual([
      {
        ...{ amount: "-100.00", text: "Transfer to savings IBAN …2345", kind: "account" },
        iban: markOf(EUROS, "account").fingerprint,
      },
      {
        ...{ amount: "95.00", text: "Transfer to savings IBAN …5679", kind: "account" },
        iban: markOf(FRANCS, "account").fingerprint,
      },
    ]);
    expect(await call("send_again", { files: [file("francs"), file("euros")] })).toEqual({ status: "done", send: [] });
  });
});

describe("a statement imported before", () => {
  it("gets the same when it is sent again, without a reading and only once", async () => {
    await importOne(FROM_FRANCS);
    const before = await kept();
    expect(before).toHaveLength(1);
    const paymentsBefore = await local.db.select().from(payments);
    await forget();

    const { send, url, ticket } = await call("send_again", { files: [file("francs"), file("unknown")] });
    expect(send).toEqual([file("francs").id]);
    expect(url).toMatch(/\/api\/import\/numbers$/);
    // Not a document Pica has: it says no more than for one it has.
    expect(await again(ticket, TO_EUROS.document)).toEqual({ status: "done" });
    expect(await kept()).toEqual([]);

    expect(await again(ticket, FROM_FRANCS.document)).toEqual({ status: "done" });
    expect(await again(ticket, FROM_FRANCS.document)).toEqual({ status: "done" });
    expect(await kept()).toEqual(before);
    expect(await local.db.select().from(payments)).toEqual(paymentsBefore);
    expect(await local.db.select({ iban: accountNumbers.iban }).from(accountNumbers)).toEqual([
      { iban: markOf(FRANCS, "account").fingerprint },
    ]);
  });

  it("isn't touched in a dry run, or without a ticket", async () => {
    await importOne(FROM_FRANCS);
    await forget();
    const { ticket } = await call("send_again", { files: [file("francs")] });
    expect((await post(sendAgain, "made-up", "x")).status).toBe(401);
    await startDryRun();
    expect(await again(ticket, FROM_FRANCS.document)).toMatchObject({ status: "stop" });
    expect(await call("send_again", { files: [file("francs")] })).toMatchObject({ status: "stop" });
    expect(await kept()).toEqual([]);
  });
});
