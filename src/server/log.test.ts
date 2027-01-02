import { setTimeout } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createLocalDb, emptyTables } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { changeAccount } from "@/server/accounts";
import { asUser, useDatabase } from "@/server/db/client";
import {
  documents,
  flags,
  holdings,
  importLog,
  payeeCategories,
  payments,
  statements,
  suspicionLimits,
} from "@/server/db/schema";
import { answerFigures, closeDocument, undoImport } from "@/server/import/review";
import { logFor } from "@/server/log";

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  family = await addSampleFamily(local.db);
});

/** The clock of the tests' database only has milliseconds, and the same time means done at once. */
const tick = () => setTimeout(2);

async function bring(name: string, status: "filed" | "pending" = "filed") {
  const reason = status === "pending" ? "scan" : null;
  const [document] = await local.db
    .insert(documents)
    .values({ onedriveId: name, name, folder: "x", status, reason })
    .returning({ id: documents.id });
  const documentId = document?.id ?? "";
  await local.db.insert(importLog).values({ documentId, event: status, reason });
  await tick();
  return documentId;
}

async function addStatement(documentId: string, kind: "movements" | "holdings") {
  const day = { firstDay: "2026-11-01", lastDay: "2026-11-30" };
  const [statement] = await local.db
    .insert(statements)
    .values({
      ...{ documentId, kind, closing: "3.00", accountId: family.everyday },
      ...(kind === "movements" ? { ...day, opening: "0.00" } : { firstDay: day.lastDay, lastDay: day.lastDay }),
    })
    .returning({ id: statements.id });
  return statement?.id ?? "";
}

it("lists changes some at a time, without tearing apart what was changed at once", async () => {
  const limits = ["high_by", "high_times", "twice_from"] as const;
  await asUser("beat", (db) => db.insert(suspicionLimits).values(limits.map((name) => ({ name, value: 1 }))));
  for (let i = 0; i < 100; i++) {
    await tick();
    await changeAccount("anna", family.everyday, { name: `Name ${i}` });
  }
  const first = await logFor("anna");
  expect(first.changes).toHaveLength(100);
  expect(first.changes[0]?.changes).toMatchObject([{ before: { name: "Name 98" }, after: { name: "Name 99" } }]);
  expect(first.names.accounts.get(family.everyday)?.name).toBe("Name 99");

  const second = await logFor("anna", { before: first.older ?? "" });
  expect(second.changes.map(({ userId, changes }) => [userId, changes.length])).toEqual([["beat", 3]]);
  expect(second.older).toBeNull();

  expect((await logFor("anna", { by: "beat" })).changes).toHaveLength(1);
  expect(await logFor("nobody")).toMatchObject({ changes: [], imports: [] });
});

it("covers the same time for both kinds, so that nothing is missing in between", async () => {
  await bring("old");
  for (let i = 0; i <= 100; i++) {
    await changeAccount("anna", family.everyday, { name: `Name ${i}` });
    await tick();
  }
  await bring("new");
  const first = await logFor("anna");
  expect(first.imports.map(({ document }) => document.name)).toEqual(["new"]);
  const second = await logFor("anna", { before: first.older ?? "" });
  expect([second.changes.length, second.imports.map(({ document }) => document.name)]).toEqual([1, ["old"]]);
});

it("says what a document brought, and which categories and types are still Claude's", async () => {
  const documentId = await bring("statement");
  const statementId = await addStatement(documentId, "movements");
  const payment = { statementId, day: "2026-11-02", amount: "1.00", text: "x" };
  await local.db.insert(payments).values([
    { ...payment, position: 0, payee: "Muster AG", category: "groceries" },
    { ...payment, position: 1, payee: "Other AG", category: "groceries" },
    { ...payment, position: 2 },
  ]);
  const depotId = await addStatement(documentId, "holdings");
  const held = {
    statementId: depotId,
    class: "shares",
    currency: "CHF",
    value: "1.50",
    isPriceInPercent: false,
  } as const;
  await local.db.insert(holdings).values([
    { ...held, position: 0, name: "A" },
    { ...held, position: 1, name: "B" },
    { ...held, position: 2, name: "CHF", class: "cash" },
  ]);
  await asUser("beat", (db) => db.insert(payeeCategories).values({ payee: "muster ag", category: "shopping" }));

  const { imports } = await logFor("anna", { by: "import" });
  expect(imports[0]?.parts.toSorted((a, b) => b.kind.localeCompare(a.kind))).toMatchObject([
    { kind: "movements", statementId, count: 3, categories: 1, classes: 0 },
    { kind: "holdings", statementId: depotId, count: 3, categories: 0, classes: 2 },
  ]);
});

it("says who answered a question, and lists what people did apart from the import", async () => {
  const documentId = await bring("statement");
  await addStatement(documentId, "movements");
  const [flag] = await local.db
    .insert(flags)
    .values({ documentId, accountId: family.everyday, kind: "unproven" })
    .returning({ id: flags.id });
  const questions = async () => (await logFor("anna")).imports[0]?.questions;
  expect(await questions()).toMatchObject([{ kind: "unproven", answer: null, userId: null }]);
  await answerFigures("beat", flag?.id ?? "", true);
  expect(await questions()).toMatchObject([{ kind: "unproven", answer: "figures_right", userId: "beat" }]);

  const byImport = await logFor("anna", { by: "import" });
  expect([byImport.changes.length, byImport.imports.length]).toEqual([0, 1]);
  const byBeat = await logFor("anna", { by: "beat" });
  expect([byBeat.changes.length, byBeat.imports.length]).toEqual([1, 0]);
});

it("keeps each time a document was brought, and only the last one counts", async () => {
  const documentId = await bring("scan", "pending");
  await closeDocument("anna", documentId);
  await tick();
  await local.db.update(documents).set({ status: "filed" }).where(eq(documents.id, documentId));
  await local.db.insert(importLog).values({ documentId, event: "filed" });
  await undoImport("anna", documentId);
  const { imports } = await logFor("anna", { by: "import" });
  expect(imports.map(({ event, isLatest, document }) => [event, isLatest, document.status])).toEqual([
    ["filed", true, "undone"],
    ["pending", false, "undone"],
  ]);
});
