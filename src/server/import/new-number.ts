import "server-only";
import { and, asc, arrayContained, eq, or, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { accountNumbers, statements } from "@/server/db/schema";

/** The numbers a document brought to an account. */
export const broughtBy = (documentId: string, accountId: string) =>
  and(eq(accountNumbers.documentId, documentId), eq(accountNumbers.accountId, accountId));

/**
 * The statements that belong to an account only because of the numbers this document brought to it: its own, and every
 * one that prints no other number. Oldest first.
 */
export const statementsByNumberOf = (db: Db, documentId: string, accountId: string) =>
  db
    .select({ documentId: statements.documentId, firstDay: statements.firstDay, lastDay: statements.lastDay })
    .from(statements)
    .where(
      or(
        and(eq(statements.documentId, documentId), eq(statements.accountId, accountId)),
        and(
          sql`cardinality(${statements.numbers}) > 0`,
          arrayContained(
            statements.numbers,
            sql`ARRAY(${db
              .select({ fingerprint: accountNumbers.fingerprint })
              .from(accountNumbers)
              .where(broughtBy(documentId, accountId))})`,
          ),
        ),
      ),
    )
    .orderBy(asc(statements.firstDay));
