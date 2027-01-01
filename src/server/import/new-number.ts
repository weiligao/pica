import "server-only";
import { and, asc, arrayContained, eq, or, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { accountNumbers, statements } from "@/server/db/schema";

/**
 * The statements that belong to an account only because of the numbers this document brought: its own, and every one
 * that prints no other number. Oldest first.
 */
export const statementsByNumberOf = (db: Db, documentId: string) =>
  db
    .select({ documentId: statements.documentId, firstDay: statements.firstDay, lastDay: statements.lastDay })
    .from(statements)
    .where(
      or(
        eq(statements.documentId, documentId),
        and(
          sql`cardinality(${statements.numbers}) > 0`,
          arrayContained(
            statements.numbers,
            sql`ARRAY(${db
              .select({ fingerprint: accountNumbers.fingerprint })
              .from(accountNumbers)
              .where(eq(accountNumbers.documentId, documentId))})`,
          ),
        ),
      ),
    )
    .orderBy(asc(statements.firstDay));
