/**
 * What people decide about an import afterwards, never during one. The routes check who may: everybody answers, also
 * when the answer takes the questioned import back; only the owner takes back any other. `userId` is who did it, for the
 * change history.
 */
import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { FlagAnswer, FlagKind } from "@/lib/import/document";
import type { Absence } from "@/lib/import/missing";
import type { Db } from "@/server/db/client";
import {
  absences,
  accountNumbers,
  accounts,
  documents,
  flags,
  importLog,
  statements,
  trades,
  users,
} from "@/server/db/schema";
import { broughtBy, statementsByNumberOf } from "./new-number";
import { asOwner } from "./store";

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
    await db.delete(trades).where(eq(trades.documentId, documentId));
    await forgetNumbers(db, documentId);
  }
  return isTaken;
}

/**
 * Of the numbers a document brought, each now counts as brought by another statement of the account that prints it, or
 * is forgotten, as it may be another account's. Without any, the last digits still say which account it is; where there
 * are none, the "number" is made of the holder's name and stays.
 */
async function forgetNumbers(db: Db, documentId: string) {
  const all = await db.select().from(accountNumbers).where(eq(accountNumbers.documentId, documentId));
  for (const accountId of new Set(all.map((number) => number.accountId))) {
    await forgetNumbersOf(db, documentId, accountId);
  }
}

async function forgetNumbersOf(db: Db, documentId: string, accountId: string) {
  const ofAccount = broughtBy(documentId, accountId);
  if (await db.$count(accounts, and(eq(accounts.id, accountId), eq(accounts.lastDigits, "")))) {
    return;
  }
  const brought = await db.delete(accountNumbers).where(ofAccount).returning();
  const others = await db
    .select({ documentId: statements.documentId, numbers: statements.numbers })
    .from(statements)
    .where(eq(statements.accountId, accountId));
  const kept = brought.flatMap((number) => {
    const other = others.find(({ numbers }) => numbers.includes(number.fingerprint));
    return other ? [{ ...number, documentId: other.documentId }] : [];
  });
  if (kept.length > 0) {
    await db.insert(accountNumbers).values(kept);
  }
}

/** Takes a document's figures back. The file stays where it is; back in the inbox, it is read again. */
export const undoImport = (userId: string, documentId: string): Promise<boolean> =>
  asOwner(userId, (db) => takeBack(db, documentId));

/** Somebody is done with a file that waited. */
export const closeDocument = (userId: string, documentId: string): Promise<boolean> =>
  asOwner(userId, (db) => settle(db, documentId, "pending", "closed"));

/** Notes the answer to a question that is still open. Returns its document and account, or null if there is none. */
async function answer(db: Db, flagId: string, kinds: FlagKind[], given: FlagAnswer) {
  const [flag] = await db
    .update(flags)
    .set({ answer: given, answeredAt: new Date() })
    .where(and(eq(flags.id, flagId), inArray(flags.kind, kinds), isNull(flags.answer)))
    .returning({ documentId: flags.documentId, accountId: flags.accountId });
  if (!flag) {
    return null;
  }
  return { documentId: flag.documentId, accountId: await accountOf(db, flag) };
}

/** The account a question is about: for an older one, the only one of its document. */
async function accountOf(db: Db, flag: { documentId: string; accountId: string | null }) {
  const [statement] = await db
    .select({ accountId: statements.accountId })
    .from(statements)
    .where(eq(statements.documentId, flag.documentId));
  return flag.accountId ?? statement?.accountId;
}

/**
 * Whose new accounts are, all or none; null leaves it open. A question somebody answered in the meantime stays as it
 * is. Returns whether any was still open.
 */
export const answerNewAccounts = (userId: string, flagIds: string[], holder: string | null): Promise<boolean> =>
  asOwner(userId, async (db) => {
    if (holder !== null && !(await db.$count(users, eq(users.id, holder)))) {
      return false;
    }
    let isAnswered = false;
    for (const flagId of flagIds) {
      const answered = await answer(db, flagId, ["new_account"], holder === null ? "holder_open" : "holder_chosen");
      if (answered?.accountId && holder !== null) {
        await db.update(accounts).set({ holderId: holder }).where(eq(accounts.id, answered.accountId));
      }
      isAnswered ||= answered !== null;
    }
    return isAnswered;
  });

const ABOUT_FIGURES: FlagKind[] = ["gap_before", "unproven", "converted", "unusual", "unexpected_debt"];

/** Whether a balance Pica couldn't be sure of is right. If not, its import is taken back. */
export const answerFigures = (userId: string, flagId: string, isRight: boolean): Promise<boolean> =>
  asOwner(userId, async (db) => {
    const given = isRight ? "figures_right" : "figures_wrong";
    const answered = await answer(db, flagId, ABOUT_FIGURES, given);
    if (answered && !isRight) {
      await takeBack(db, answered.documentId);
    }
    return answered !== null;
  });

/** That all figures these questions ask about are right, all or none. Returns whether any was still open. */
export const confirmFigures = (userId: string, flagIds: string[]): Promise<boolean> =>
  asOwner(userId, async (db) => {
    let isAnswered = false;
    for (const flagId of flagIds) {
      isAnswered = (await answer(db, flagId, ABOUT_FIGURES, "figures_right")) !== null || isAnswered;
    }
    return isAnswered;
  });

/** Takes back every statement with the numbers a document brought, and forgets them: they are another account's. */
async function splitOff(db: Db, documentId: string, accountId: string) {
  const all = await statementsByNumberOf(db, documentId, accountId);
  // First, or a statement taken back later would keep them.
  await db.delete(accountNumbers).where(broughtBy(documentId, accountId));
  for (const statement of all) {
    await takeBack(db, statement.documentId);
  }
}

/** Whether a new number is the same account's. If not, its imports are taken back, and get an account of their own. */
export const answerNewNumber = (userId: string, flagId: string, isSameAccount: boolean): Promise<boolean> =>
  asOwner(userId, async (db) => {
    const answered = await answer(db, flagId, ["new_number"], isSameAccount ? "same_account" : "other_account");
    if (answered?.accountId && !isSameAccount) {
      await splitOff(db, answered.documentId, answered.accountId);
    }
    return answered !== null;
  });

/** The number was another account's after all, though somebody said it was the same. */
export const correctNewNumber = (userId: string, flagId: string): Promise<boolean> =>
  asOwner(userId, async (db) => {
    const [flag] = await db
      .update(flags)
      .set({ answer: "other_account", answeredAt: new Date() })
      .where(and(eq(flags.id, flagId), eq(flags.kind, "new_number"), eq(flags.answer, "same_account")))
      .returning({ documentId: flags.documentId, accountId: flags.accountId });
    const accountId = flag && (await accountOf(db, flag));
    if (accountId) {
      await splitOff(db, flag.documentId, accountId);
    }
    return flag !== undefined;
  });

/** Somebody said that a statement doesn't exist, so that it isn't missed anymore. Returns whether the account does. */
export const addAbsence = (userId: string, accountId: string, days: Absence): Promise<boolean> =>
  asOwner(userId, async (db) => {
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
  asOwner(
    userId,
    async (db) => (await db.delete(absences).where(eq(absences.id, id)).returning({ id: absences.id })).length > 0,
  );
