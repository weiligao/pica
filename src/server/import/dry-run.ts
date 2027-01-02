/**
 * A dry run of the import: Claude hands in real files as always, and Pica only notes what it made of them. The report
 * imports them all again in a transaction that is undone, so it says what the real import would do, also where one
 * statement builds on another.
 */
import "server-only";
import { createHash } from "node:crypto";
import { and, asc, eq, isNull, lt, sql } from "drizzle-orm";
import { unstable_rethrow } from "next/navigation";
import type { FlagKind, PendingReason } from "@/lib/import/document";
import { shortenNumbers } from "@/lib/import/numbers";
import type { FileRef } from "@/lib/import/statement";
import { asUser, withDb, type Db } from "@/server/db/client";
import {
  documents,
  dryRunFiles,
  dryRuns,
  flags,
  type DryRunOutcome,
  type Part,
  type PreparedStatement,
  type PreparedTrades,
} from "@/server/db/schema";
import {
  asOwner,
  fileOtherIn,
  hasTooManyMisfitsIn,
  importStatementsIn,
  rehearse,
  setAsideIn,
  settledPlaceOf,
} from "./store";
import { importTradesIn } from "./trades";

const DAYS = 7;

/** All that Claude hears about a file: not where it would go, so that it can't move it there. */
export const NOTED = { status: "noted" } as const;
export const STOPPED = {
  status: "stop",
  message: "A dry run has started or ended since. Leave all files where they are, and report this.",
} as const;

export const currentDryRun = () =>
  withDb(async (db) => {
    const [dryRun] = await db.select().from(dryRuns);
    return dryRun ?? null;
  });

/**
 * Changes with everything Claude does in the dry run, without working out the report. Null if none is on. Not through
 * `asOwner`, which would wait for a running import, and make the next step wait.
 */
export const dryRunVersion = (ownerId: string) =>
  asUser(ownerId, async (db) => {
    const [dryRun] = await db.select().from(dryRuns);
    if (!dryRun) {
      return null;
    }
    const { onedriveId, name, problems, handedInAt } = dryRunFiles;
    const noted = await db.select({ onedriveId, name, problems, handedInAt }).from(dryRunFiles).orderBy(onedriveId);
    return createHash("sha256")
      .update(JSON.stringify([dryRun.id, noted]))
      .digest("hex");
  });

export const startDryRun = () =>
  asOwner(null, async (db) => {
    if (!(await db.$count(dryRuns))) {
      await db.insert(dryRuns).values({});
    }
  });

/** With everything noted in it. From then on, imports are real again. */
export const endDryRun = () =>
  asOwner(null, async (db) => {
    await db.delete(dryRuns);
  });

/** What was noted goes after some days. The dry run stays on, or the next import would be real without a warning. */
export async function dropOldDryRunFiles() {
  if (await currentDryRun()) {
    const before = new Date(Date.now() - DAYS * 86_400_000);
    await asOwner(null, (db) => db.delete(dryRunFiles).where(lt(dryRunFiles.createdAt, before)));
  }
}

const note = (dryRunId: string, files: FileRef[], values: Partial<typeof dryRunFiles.$inferInsert>) =>
  asOwner(null, async (db) => {
    for (const { id: onedriveId, name: fullName } of files) {
      const name = shortenNumbers(fullName);
      await db
        .insert(dryRunFiles)
        .values({ ...values, dryRunId, onedriveId, name })
        .onConflictDoUpdate({
          target: [dryRunFiles.dryRunId, dryRunFiles.onedriveId],
          set: { ...values, name },
        });
    }
  });

export const noteInbox = (dryRunId: string, files: FileRef[]) => note(dryRunId, files, {});

export const noteProblems = (dryRunId: string, file: FileRef, problems: string[]) =>
  note(dryRunId, [file], { problems });

export async function noteOutcome(dryRunId: string, file: FileRef, outcome: DryRunOutcome) {
  await note(dryRunId, [file], { outcome, handedInAt: new Date() });
  return NOTED;
}

/** Only what the report needs: the figures themselves have been checked. */
function shortened(statement: PreparedStatement): { statement: PreparedStatement; count: number } {
  const file = { ...statement.file, name: shortenNumbers(statement.file.name) };
  const own = { ...statement, file, printedName: null, partName: null, expectedPensions: [] };
  switch (own.kind) {
    case "movements":
      return { statement: { ...own, payments: [] }, count: own.payments.length };
    case "holdings":
      return {
        statement: { ...own, holdings: [], printed: { figures: [], isins: [], numbers: [] } },
        count: own.holdings.length,
      };
    case "value":
      return { statement: { ...own, figures: [] }, count: 0 };
    case "loan":
      // Its terms stay: the next document is compared with them.
      return {
        statement: { ...own, borrowers: [], printed: { figures: [], shares: [], days: [] } },
        count: 0,
      };
  }
}

export function outcomeOf([first, ...more]: Part[], fingerprint: string): DryRunOutcome {
  if (!first) {
    throw new Error("A document without a statement");
  }
  return {
    kind: "statement",
    ...shortened(first.statement),
    fingerprint,
    doubts: first.doubts,
    more: more.map(({ statement, doubts }) => ({ ...shortened(statement), doubts })),
  };
}

/** The same for what happened in a depot. */
export function tradesOutcomeOf(trades: PreparedTrades, doubts: FlagKind[], fingerprint: string): DryRunOutcome {
  const file = { ...trades.file, name: shortenNumbers(trades.file.name) };
  const printed = { figures: [], isins: [] };
  return {
    kind: "trades",
    trades: { ...trades, file, trades: [], printed, references: [] },
    count: trades.trades.length,
    ...{ fingerprint, doubts },
  };
}

function importAgain(db: Db, file: FileRef, outcome: DryRunOutcome) {
  switch (outcome.kind) {
    case "statement":
      return importStatementsIn(db, [outcome, ...(outcome.more ?? [])], outcome.fingerprint, null);
    case "trades":
      return importTradesIn(db, outcome.trades, outcome.doubts, outcome.fingerprint);
    case "other":
      return fileOtherIn(db, file, outcome.document, outcome.account);
    case "aside":
      return setAsideIn(db, file, outcome.reason, outcome.fingerprint);
  }
}

/** Where a file would go, what somebody would be asked, and why it would wait. */
interface Judged {
  status: "filed" | "duplicate" | "pending";
  name: string;
  folder: string;
  questions: FlagKind[];
  reason: PendingReason | null;
}

async function judgeFile(db: Db, file: FileRef, outcome: DryRunOutcome): Promise<Judged> {
  const place = await importAgain(db, file, outcome);
  const [document] = await db
    .select({ id: documents.id, reason: documents.reason })
    .from(documents)
    .where(eq(documents.onedriveId, file.id));
  const open = document
    ? await db
        .select({ kind: flags.kind })
        .from(flags)
        .where(and(eq(flags.documentId, document.id), isNull(flags.answer)))
    : [];
  return { ...place, questions: [...new Set(open.map(({ kind }) => kind))], reason: document?.reason ?? null };
}

/** Every file of the dry run, those Claude hasn't handed in last. `null` as its judgment: importing it would fail. */
export const dryRunReport = (dryRunId: string) =>
  rehearse(async (db) => {
    const noted = await db
      .select()
      .from(dryRunFiles)
      .where(eq(dryRunFiles.dryRunId, dryRunId))
      .orderBy(sql`${dryRunFiles.handedInAt} NULLS LAST`, asc(dryRunFiles.createdAt), asc(dryRunFiles.name));
    const files = [];
    for (const { onedriveId: id, name, problems, outcome } of noted) {
      const file = { id, name };
      // Imported before: the real import would only move it.
      const isKnown = (await settledPlaceOf(db, id, name)) !== null;
      const judged =
        isKnown || !outcome
          ? null
          : await db
              .transaction((step) => judgeFile(step, file, outcome))
              // Of this file alone. The real import would end with the same error.
              .catch((error: unknown) => {
                unstable_rethrow(error);
                return null;
              });
      files.push({ id, name, problems, outcome, isKnown, judged });
    }
    return { files, wouldStop: await hasTooManyMisfitsIn(db) };
  });
