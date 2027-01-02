/** Keeps hashes of the numbers that say who a payment was with, which its stored text has only the end of. */
import "server-only";
import { and, eq, exists, inArray, isNull } from "drizzle-orm";
import type { FileRef } from "@/lib/import/statement";
import { ibansIn, numbersOfPayments } from "@/lib/import/payment-numbers";
import type { Db } from "@/server/db/client";
import { accountNumbers, accounts, documents, paymentNumbers, payments, statements } from "@/server/db/schema";
import { markOf } from "./account-number";

/** Reads them in a document's text, for all payments imported from it. */
export async function keepNumbers(db: Db, documentId: string, text: string): Promise<void> {
  const all = await db
    .select({ id: payments.id, text: payments.text, currency: accounts.currency, ownNumbers: statements.numbers })
    .from(payments)
    .innerJoin(statements, eq(statements.id, payments.statementId))
    .innerJoin(accounts, eq(accounts.id, statements.accountId))
    .where(eq(statements.documentId, documentId));
  const ofAccounts = new Map<string, string>();
  for (const iban of ibansIn(text)) {
    for (const currency of new Set(all.map((payment) => payment.currency))) {
      ofAccounts.set(`${currency}:${iban}`, markOf(iban, currency).fingerprint);
    }
  }
  const found = numbersOfPayments(
    text,
    all.map(({ text: stored, currency, ownNumbers }) => ({
      text: stored,
      isOwn: (iban) => ownNumbers.includes(ofAccounts.get(`${currency}:${iban}`) ?? ""),
    })),
  );
  const rows = all.flatMap(({ id }, i) =>
    (found[i] ?? []).map(({ kind, value }) => ({ paymentId: id, kind, fingerprint: markOf(value, kind).fingerprint })),
  );
  if (rows.length > 0) {
    await db.insert(paymentNumbers).values(rows).onConflictDoNothing();
  }
  for (const [key, fingerprint] of ofAccounts) {
    await db
      .update(accountNumbers)
      .set({ iban: markOf(key.slice(key.indexOf(":") + 1), "account").fingerprint })
      .where(and(eq(accountNumbers.fingerprint, fingerprint), isNull(accountNumbers.iban)));
  }
  await db.update(documents).set({ hasNumbers: true }).where(eq(documents.id, documentId));
}

/** Filed documents with payments, whose numbers were never read. */
const isWithout = (db: Db) =>
  and(
    eq(documents.status, "filed"),
    eq(documents.hasNumbers, false),
    exists(
      db
        .select({ id: payments.id })
        .from(payments)
        .innerJoin(statements, eq(statements.id, payments.statementId))
        .where(eq(statements.documentId, documents.id)),
    ),
  );

export async function filesWithoutNumbers(db: Db, files: FileRef[]): Promise<string[]> {
  const ids = files.map(({ id }) => id);
  const found = await db
    .select({ id: documents.onedriveId })
    .from(documents)
    .where(and(inArray(documents.onedriveId, ids), isWithout(db)));
  return found.map(({ id }) => id);
}

/** The document a file is, if its numbers were never read. By its content, so that no other can add any. */
export async function documentWithoutNumbers(db: Db, fingerprint: string): Promise<string | null> {
  const [found] = await db
    .select({ id: documents.id })
    .from(documents)
    .where(and(eq(documents.fingerprint, fingerprint), isWithout(db)));
  return found?.id ?? null;
}
