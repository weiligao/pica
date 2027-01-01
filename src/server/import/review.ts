/** What the owner decides about an import afterwards. For anybody else, Postgres changes nothing. */
import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { FlagAnswer, FlagKind } from "@/lib/import/document";
import type { Absence } from "@/lib/import/missing";
import { asUser, type Db } from "@/server/db/client";
import { absences, accountNumbers, accounts, documents, flags, importLog, statements, users } from "@/server/db/schema";

/** One at a time, and never during an import. */
const alone = <T>(userId: string, step: (db: Db) => Promise<T>): Promise<T> =>
  asUser(userId, async (db) => {
    await db.execute(sql`SELECT pg_advisory_xact_lock(2)`);
    return step(db);
  });

/** Changes a document's status if it still has the one expected. Returns whether it had. */
async function settle(db: Db, documentId: string, from: "filed" | "pending", to: "undone" | "closed") {
  const changed = await db
    .update(documents)
    .set({ status: to, reason: null })
    .where(and(eq(documents.id, documentId), eq(documents.status, from)))
    .returning({ id: documents.id });
  if (changed.length === 0) {
    return false;
  }
  await db.insert(importLog).values({ documentId, event: to });
  return true;
}

async function takeBack(db: Db, documentId: string) {
  const isTaken = await settle(db, documentId, "filed", "undone");
  if (isTaken) {
    await db.delete(statements).where(eq(statements.documentId, documentId));
  }
  return isTaken;
}

/** Takes a document's figures back. The file stays where it is; back in the inbox, it is read again. */
export const undoImport = (userId: string, documentId: string): Promise<boolean> =>
  alone(userId, (db) => takeBack(db, documentId));

/** Somebody is done with a file that waited. */
export const closeDocument = (userId: string, documentId: string): Promise<boolean> =>
  alone(userId, (db) => settle(db, documentId, "pending", "closed"));

/** Notes the answer to a question that is still open. Returns its document and account, or null if there is none. */
async function answer(db: Db, flagId: string, kind: FlagKind, given: FlagAnswer) {
  const [flag] = await db
    .update(flags)
    .set({ answer: given, answeredAt: new Date() })
    .where(and(eq(flags.id, flagId), eq(flags.kind, kind), isNull(flags.answer)))
    .returning({ documentId: flags.documentId });
  if (!flag) {
    return null;
  }
  const [statement] = await db
    .select({ accountId: statements.accountId })
    .from(statements)
    .where(eq(statements.documentId, flag.documentId));
  return { ...flag, accountId: statement?.accountId };
}

/** Whose a new account is; null leaves it open. */
export const answerNewAccount = (userId: string, flagId: string, holder: string | null): Promise<boolean> =>
  alone(userId, async (db) => {
    if (holder !== null && !(await db.$count(users, eq(users.id, holder)))) {
      return false;
    }
    const answered = await answer(db, flagId, "new_account", holder === null ? "holder_open" : "holder_chosen");
    if (answered?.accountId && holder !== null) {
      await db.update(accounts).set({ holderId: holder }).where(eq(accounts.id, answered.accountId));
    }
    return answered !== null;
  });

/** Whether a new number is the same account's. If not, the import is taken back, and gets an account of its own. */
export const answerNewNumber = (userId: string, flagId: string, isSameAccount: boolean): Promise<boolean> =>
  alone(userId, async (db) => {
    const answered = await answer(db, flagId, "new_number", isSameAccount ? "same_account" : "other_account");
    if (answered && !isSameAccount) {
      await takeBack(db, answered.documentId);
      await db.delete(accountNumbers).where(eq(accountNumbers.documentId, answered.documentId));
    }
    return answered !== null;
  });

/** Somebody said that a statement doesn't exist, so that it isn't missed anymore. Returns whether the account does. */
export const addAbsence = (userId: string, accountId: string, days: Absence): Promise<boolean> =>
  asUser(userId, async (db) => {
    if (!(await db.$count(accounts, eq(accounts.id, accountId)))) {
      return false;
    }
    await db
      .insert(absences)
      .values({ accountId, ...days })
      .onConflictDoNothing();
    return true;
  });

/** It exists after all. Returns whether there was such a note. */
export const removeAbsence = (userId: string, id: string): Promise<boolean> =>
  asUser(
    userId,
    async (db) => (await db.delete(absences).where(eq(absences.id, id)).returning({ id: absences.id })).length > 0,
  );
