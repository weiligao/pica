import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { documents, flags, importLog, payments, statements } from "./schema";

// What the tables refuse by themselves, whatever the code does.

let local: Awaited<ReturnType<typeof createLocalDb>>;
let accountId: string;
let documentId: string;
beforeAll(async () => {
  local = await createLocalDb();
}, 60_000);
afterAll(() => local.client.close());

const file = { name: "a.pdf", folder: "Statements" };
beforeEach(async () => {
  await emptyTables(local.client);
  accountId = (await addSampleFamily(local.db)).everyday;
  const [document] = await local.db
    .insert(documents)
    .values({ ...file, onedriveId: "one", status: "filed" })
    .returning();
  documentId = document?.id ?? "";
});

const november = { firstDay: "2026-11-01", lastDay: "2026-11-30", opening: "0.10", closing: "9999999999999999.99" };

it("keeps amounts exactly", async () => {
  await local.db.insert(statements).values({ accountId, documentId, ...november });
  const [found] = await local.db.select({ opening: statements.opening, closing: statements.closing }).from(statements);
  expect(found).toEqual({ opening: "0.10", closing: "9999999999999999.99" });
});

it("counts a period of an account once", async () => {
  await local.db.insert(statements).values({ accountId, documentId, ...november });
  await expect(local.db.insert(statements).values({ accountId, documentId, ...november })).rejects.toThrow();
});

it("refuses a file twice, a period that ends before it starts, and a place on the statement twice", async () => {
  await expect(
    local.db.insert(documents).values({ ...file, onedriveId: "one", status: "duplicate" }),
  ).rejects.toThrow();
  await expect(
    local.db.insert(statements).values({ accountId, documentId, ...november, lastDay: "2026-10-31" }),
  ).rejects.toThrow();
  const [statement] = await local.db
    .insert(statements)
    .values({ accountId, documentId, ...november })
    .returning();
  const payment = { statementId: statement?.id ?? "", position: 0, day: "2026-11-02", amount: "1", text: "Kiosk" };
  await local.db.insert(payments).values(payment);
  await expect(local.db.insert(payments).values(payment)).rejects.toThrow();
});

it("knows why a file is pending, and when something was answered", async () => {
  await expect(local.db.insert(documents).values({ ...file, onedriveId: "two", status: "pending" })).rejects.toThrow();
  await expect(
    local.db.insert(flags).values({ documentId, kind: "new_account", answer: "holder_open" }),
  ).rejects.toThrow();
});

it("keeps the import log as it was written, and the documents in it, even for the owner of the tables", async () => {
  await local.db.insert(importLog).values({ documentId, event: "filed" });
  await expect(local.db.update(importLog).set({ event: "undone" })).rejects.toThrow();
  await expect(local.db.delete(importLog)).rejects.toThrow();
  await expect(local.client.exec("TRUNCATE import_log")).rejects.toThrow();
  await expect(local.db.delete(documents)).rejects.toThrow();
  expect(await local.db.select({ event: importLog.event }).from(importLog)).toEqual([{ event: "filed" }]);
});

it("keeps an opening balance and a period only for movements", async () => {
  const day = { accountId, documentId, kind: "holdings", lastDay: "2026-11-30", closing: "1" } as const;
  const add = (values: object) => local.db.insert(statements).values({ ...day, firstDay: "2026-11-30", ...values });
  await expect(add({ opening: "1" })).rejects.toThrow();
  await expect(add({ firstDay: "2026-11-01" })).rejects.toThrow();
  await expect(add({ kind: "movements" })).rejects.toThrow();
  await add({});
});
