/** The log: what Claude and Pica did with each document, and what people changed. It is put together here, never stored. */
import "server-only";
import { aliasedTable, and, desc, eq, gte, inArray, isNotNull, isNull, lt, max, ne, sql } from "drizzle-orm";
import type { ChangeEntry } from "@/lib/changes";
import type { ChangeNames } from "@/lib/change-text";
import type { ImportEntry, ImportPart, OwnEvent, Question } from "@/lib/import-log";
import { isPayeeOfPayment } from "@/server/categories";
import { changesIn, exactTime, namesFor } from "@/server/changes";
import { asUser, type Db } from "@/server/db/client";
import {
  changeLog,
  documents,
  flags,
  holdingClasses,
  holdings,
  importLog,
  instruments,
  payeeCategories,
  paymentCategories,
  payments,
  statements,
  trades,
} from "@/server/db/schema";

const OWN_EVENTS: OwnEvent[] = ["filed", "duplicate", "pending", "renamed"];

/** How many are shown at once, by when they happened: one person changes several things at a time. */
const CHANGES = 100;
const IMPORTS = 300;

/** The time to start from, so that not more than `count` are shown; null if all are. */
async function startOf(
  db: Db,
  table: typeof changeLog | typeof importLog,
  isShown: ReturnType<typeof and>,
  count: number,
): Promise<string | null> {
  const time = exactTime(table.createdAt);
  const times = await db
    .selectDistinct({ time })
    .from(table)
    .where(isShown)
    .orderBy(desc(time))
    .limit(count + 1);
  return times.length > count ? (times[count - 1]?.time ?? null) : null;
}

/** What each document brought, as far as it still counts. */
async function partsOf(db: Db, documentIds: string[]): Promise<(ImportPart & { documentId: string })[]> {
  const counted = (rows: { statementId: string; count: number; assumed: number }[]) =>
    new Map(rows.map((row) => [row.statementId, row]));
  const ofDocuments = inArray(statements.documentId, documentIds);
  const all = await db
    .select({
      ...{ documentId: statements.documentId, accountId: statements.accountId },
      ...{ statementId: statements.id, kind: statements.kind },
    })
    .from(statements)
    .where(ofDocuments)
    .orderBy(statements.id);
  const isClaudesCategory = and(
    isNotNull(payments.category),
    isNull(paymentCategories.category),
    isNull(payeeCategories.category),
  );
  const ofPayments = counted(
    await db
      .select({
        statementId: payments.statementId,
        count: sql<number>`count(*)::int`,
        assumed: sql<number>`(count(*) FILTER (WHERE ${isClaudesCategory}))::int`,
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .where(ofDocuments)
      .groupBy(payments.statementId),
  );
  // Cash is what it is.
  const isClaudesClass = and(ne(holdings.class, "cash"), isNull(holdingClasses.class), isNull(instruments.class));
  const ofHoldings = counted(
    await db
      .select({
        statementId: holdings.statementId,
        count: sql<number>`count(*)::int`,
        assumed: sql<number>`(count(*) FILTER (WHERE ${isClaudesClass}))::int`,
      })
      .from(holdings)
      .innerJoin(statements, eq(statements.id, holdings.statementId))
      .leftJoin(holdingClasses, eq(holdingClasses.isin, holdings.isin))
      .leftJoin(instruments, eq(instruments.isin, holdings.isin))
      .where(ofDocuments)
      .groupBy(holdings.statementId),
  );
  const ofTrades = await db
    .select({ documentId: trades.documentId, accountId: trades.accountId, count: sql<number>`count(*)::int` })
    .from(trades)
    .where(inArray(trades.documentId, documentIds))
    .groupBy(trades.documentId, trades.accountId);
  return [
    ...all.map((statement) => {
      const { count = 0, assumed: categories = 0 } = ofPayments.get(statement.statementId) ?? {};
      const held = ofHoldings.get(statement.statementId);
      return {
        ...statement,
        count: statement.kind === "holdings" ? (held?.count ?? 0) : count,
        categories,
        classes: held?.assumed ?? 0,
      };
    }),
    ...ofTrades.map((each) => ({ ...each, statementId: null, kind: "trades" as const, categories: 0, classes: 0 })),
  ];
}

/** The questions about documents, with who answered them last. */
async function questionsOf(db: Db, documentIds: string[]): Promise<(Question & { documentId: string })[]> {
  const asked = await db
    .select({
      ...{ documentId: flags.documentId, accountId: flags.accountId },
      ...{ kind: flags.kind, answer: flags.answer },
    })
    .from(flags)
    .where(inArray(flags.documentId, documentIds))
    .orderBy(flags.createdAt, flags.id);
  const documentId = sql`${changeLog.subject}->>'document_id'`;
  const answers = await db
    .select({ subject: changeLog.subject, userId: changeLog.userId })
    .from(changeLog)
    .where(and(eq(changeLog.table, "flags"), inArray(documentId, documentIds)))
    .orderBy(changeLog.id);
  const keyOf = (...parts: (string | null | undefined)[]) => parts.map((part) => part ?? "").join(" ");
  const users = new Map(
    answers.map(({ subject, userId }) => [keyOf(subject.document_id, subject.account_id, subject.kind), userId]),
  );
  return asked.map((question) => ({
    ...question,
    userId: users.get(keyOf(question.documentId, question.accountId, question.kind)) ?? null,
  }));
}

async function importsIn(db: Db, isShown: ReturnType<typeof and>): Promise<ImportEntry[]> {
  const later = aliasedTable(importLog, "later");
  const latest = db
    .select({ id: max(later.id) })
    .from(later)
    .where(and(eq(later.documentId, importLog.documentId), inArray(later.event, ["filed", "duplicate", "pending"])));
  const rows = await db
    .select({
      ...{ id: importLog.id, at: importLog.createdAt, event: importLog.event },
      document: {
        id: documents.id,
        name: documents.name,
        status: documents.status,
        reason: documents.reason,
        kind: documents.kind,
      },
      isLatest: sql<boolean>`${importLog.id} >= (${latest})`,
    })
    .from(importLog)
    .innerJoin(documents, eq(documents.id, importLog.documentId))
    .where(isShown)
    .orderBy(desc(importLog.id));
  const ids = [...new Set(rows.map(({ document }) => document.id))];
  const parts = Map.groupBy(await partsOf(db, ids), ({ documentId }) => documentId);
  const questions = Map.groupBy(await questionsOf(db, ids), ({ documentId }) => documentId);
  return rows.map(({ event, ...row }) => ({
    ...row,
    event: event as OwnEvent,
    parts: parts.get(row.document.id) ?? [],
    questions: questions.get(row.document.id) ?? [],
  }));
}

/**
 * The log, newest first and some at a time: everything, only the import, or what one person did. `before`: the `older`
 * of the page before. Both kinds cover the same span of time.
 */
export const logFor = (
  userId: string,
  { by, before }: { by?: string; before?: string } = {},
): Promise<{ changes: ChangeEntry[]; imports: ImportEntry[]; names: ChangeNames; older: string | null }> =>
  asUser(userId, async (db) => {
    const isBefore = (table: typeof changeLog | typeof importLog) =>
      before === undefined ? undefined : lt(table.createdAt, sql`${before}::timestamptz`);
    const isOfPerson = by === undefined ? undefined : eq(changeLog.userId, by);
    const isChange = and(isBefore(changeLog), isOfPerson);
    const isImport = and(isBefore(importLog), inArray(importLog.event, OWN_EVENTS));
    const hasChanges = by !== "import";
    const hasImports = by === undefined || by === "import";
    const starts = [
      hasChanges ? await startOf(db, changeLog, isChange, CHANGES) : null,
      hasImports ? await startOf(db, importLog, isImport, IMPORTS) : null,
    ].filter((start) => start !== null);
    const older = starts.toSorted().at(-1) ?? null;
    const isAfter = (table: typeof changeLog | typeof importLog) =>
      older === null ? undefined : gte(table.createdAt, sql`${older}::timestamptz`);
    const changes = hasChanges ? await changesIn(db, and(isChange, isAfter(changeLog))) : [];
    const imports = hasImports ? await importsIn(db, and(isImport, isAfter(importLog))) : [];
    const names = await namesFor(
      db,
      changes.flatMap((entry) => entry.changes),
      imports.flatMap(({ parts }) => parts.map(({ accountId }) => accountId)),
    );
    return { changes, imports, names, older };
  });
