/** What the pages show of statements and payments. Everyone who signs in sees all of it. */
import "server-only";
import { asc, desc, eq, isNull, max, notInArray } from "drizzle-orm";
import { gaps } from "@/lib/import/periods";
import { asUser } from "@/server/db/client";
import { accounts, banks, documents, flags, importLog, payments, statements } from "@/server/db/schema";

/** What `accountName` and `accountLine` need. */
const account = {
  id: accounts.id,
  bank: banks.name,
  type: accounts.type,
  lastDigits: accounts.lastDigits,
  currency: accounts.currency,
  name: accounts.name,
};
const period = { firstDay: statements.firstDay, lastDay: statements.lastDay };

/** Newest first. */
export const statementsOf = (userId: string, accountId: string) =>
  asUser(userId, (db) =>
    db
      .select({
        id: statements.id,
        ...period,
        closing: statements.closing,
        printedName: statements.printedName,
        document: { id: documents.id, name: documents.name, folder: documents.folder },
      })
      .from(statements)
      .innerJoin(documents, eq(documents.id, statements.documentId))
      .where(eq(statements.accountId, accountId))
      .orderBy(desc(statements.lastDay), desc(statements.firstDay)),
  );

/** One statement with its payments in the order printed, or null. */
export const statementWithPayments = (userId: string, statementId: string) =>
  asUser(userId, async (db) => {
    const [statement] = await db
      .select({
        ...period,
        opening: statements.opening,
        closing: statements.closing,
        account,
        document: { name: documents.name, folder: documents.folder },
      })
      .from(statements)
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .innerJoin(documents, eq(documents.id, statements.documentId))
      .where(eq(statements.id, statementId));
    if (!statement) {
      return null;
    }
    const ofStatement = await db
      .select({ id: payments.id, day: payments.day, amount: payments.amount, text: payments.text })
      .from(payments)
      .where(eq(payments.statementId, statementId))
      .orderBy(asc(payments.position));
    return { ...statement, payments: ofStatement };
  });

/** What a person should look at: open questions, files that wait, and missing statements. Oldest first. */
export const toCheck = (userId: string) =>
  asUser(userId, async (db) => {
    const questions = await db
      .select({
        id: flags.id,
        kind: flags.kind,
        account,
        holderId: accounts.holderId,
        ...period,
        printedName: statements.printedName,
        document: { name: documents.name, folder: documents.folder },
      })
      .from(flags)
      .innerJoin(documents, eq(documents.id, flags.documentId))
      // None for a document whose figures were taken back: then there is nothing left to ask.
      .innerJoin(statements, eq(statements.documentId, documents.id))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .where(isNull(flags.answer))
      .orderBy(asc(flags.createdAt), asc(flags.id));
    const waiting = await db
      .select({ id: documents.id, name: documents.name, folder: documents.folder, reason: documents.reason })
      .from(documents)
      .where(eq(documents.status, "pending"))
      .orderBy(asc(documents.createdAt), asc(documents.id));
    const all = await db
      .select({ account, ...period })
      .from(statements)
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .orderBy(asc(accounts.createdAt), asc(accounts.id));
    const known = new Map(all.map((statement) => [statement.account.id, statement.account]));
    const missing = [...known].flatMap(([id, account]) =>
      gaps(all.filter((statement) => statement.account.id === id)).map((gap) => ({ ...gap, account })),
    );
    return { questions, waiting, missing };
  });

/** When Claude last brought a file, or null. */
export const lastImport = (userId: string) =>
  asUser(userId, async (db) => {
    const [log] = await db
      .select({ at: max(importLog.createdAt) })
      .from(importLog)
      .where(notInArray(importLog.event, ["undone", "closed"]));
    return log?.at ?? null;
  });
