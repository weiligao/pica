/** What the import adds about a depot's purchases, sales, payouts and fees. Like `store.ts`, which has what all share. */
import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { FlagKind, PendingReason } from "@/lib/import/document";
import { DUPLICATES_FOLDER, otherFiling } from "@/lib/import/filing";
import type { Db } from "@/server/db/client";
import {
  accountNumbers,
  accounts,
  banks,
  documents,
  flags,
  statements,
  trades,
  type PreparedTrades,
} from "@/server/db/schema";
import {
  asOwner,
  importing,
  isBank,
  saveDocument,
  setAsideIn,
  settledPlaceOf,
  shared,
  WITH_HOLDINGS,
  type Placed,
} from "./store";

const canHold = inArray(accounts.type, [...WITH_HOLDINGS]);

/** An account's number is stored per currency, and a document may only print that of the trade. */
export const depotCurrencies = (): Promise<string[]> =>
  asOwner(null, async (db) => {
    const found = await db.selectDistinct({ currency: accounts.currency }).from(accounts).where(canHold);
    // Any will do to compare the number with the document.
    return found.length > 0 ? found.map(({ currency }) => currency) : ["CHF"];
  });

interface Depot {
  id: string;
  bank: string;
  fileLabel: string;
}

/** The depot a document is for, by its full number or else the last digits at its bank; or why it has to wait. */
async function findDepot(db: Db, { bank, numbers, lastDigits }: PreparedTrades): Promise<Depot | PendingReason> {
  const fingerprints = numbers.flatMap(({ mark }) => [mark.fingerprint, shared(mark.fingerprint)]);
  const all = await db
    .selectDistinct({ id: accounts.id, bank: banks.name, fileLabel: accounts.fileLabel, type: accounts.type })
    .from(accounts)
    .innerJoin(banks, eq(banks.id, accounts.bankId))
    .leftJoin(accountNumbers, eq(accountNumbers.accountId, accounts.id))
    .where(
      and(
        canHold,
        lastDigits === null
          ? inArray(accountNumbers.fingerprint, fingerprints)
          : and(isBank(bank), eq(sql`right(${accounts.lastDigits}, 4)`, lastDigits)),
      ),
    );
  const withHoldings = await db
    .selectDistinct({ accountId: statements.accountId })
    .from(statements)
    .where(eq(statements.kind, "holdings"));
  // Its statements may have been taken back. Anything else, such as a cash account of an unknown type, needs one.
  const found = all.filter(
    ({ id, type }) => type === "securities" || withHoldings.some(({ accountId }) => accountId === id),
  );
  const [depot, other] = found;
  if (other) {
    return "unclear_account";
  }
  return depot ?? "unknown_depot";
}

/** Imports all trades of a document, or none. */
export async function importTradesIn(
  db: Db,
  prepared: PreparedTrades,
  doubts: FlagKind[],
  fingerprint: string,
): Promise<Placed> {
  const { file, document } = prepared;
  const settled = await settledPlaceOf(db, file.id, file.name);
  if (settled) {
    return settled;
  }
  const isFile = and(eq(documents.fingerprint, fingerprint), eq(documents.status, "filed"));
  if ((await db.$count(documents, isFile)) > 0) {
    await saveDocument(db, file, fingerprint, "duplicate", null);
    return { status: "duplicate", name: file.name, folder: DUPLICATES_FOLDER };
  }
  const depot = await findDepot(db, prepared);
  if (typeof depot === "string") {
    return setAsideIn(db, file, depot, fingerprint);
  }
  const place = otherFiling(document, depot, file.name);
  const documentId = await saveDocument(db, file, fingerprint, "filed", null, {
    kind: document.kind,
    filedName: place.name,
    filedFolder: place.folder,
  });
  if (prepared.trades.length > 0) {
    await db
      .insert(trades)
      .values(prepared.trades.map((trade, position) => ({ ...trade, position, documentId, accountId: depot.id })));
  }
  for (const kind of doubts) {
    await db.insert(flags).values({ documentId, accountId: depot.id, kind });
  }
  return { status: "filed", ...place };
}

export const importTrades = (...document: [PreparedTrades, FlagKind[], fingerprint: string]): Promise<Placed> =>
  importing((db) => importTradesIn(db, ...document));
