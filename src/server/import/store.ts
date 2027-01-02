/**
 * What the import adds to the database, always as the owner and all or nothing. Answers go to Claude, so they only say
 * where a file goes, never what Pica knows about an account.
 */
import "server-only";
import { and, eq, gt, inArray, isNotNull, isNull, ne, notExists, or, sql } from "drizzle-orm";
import type { AccountType } from "@/lib/accounts";
import type { FlagKind, OtherKind, PendingReason } from "@/lib/import/document";
import {
  DUPLICATES_FOLDER,
  fileLabel,
  INBOX,
  isNumbered,
  otherFiling,
  PENDING_FOLDER,
  sharedFiling,
  statementFiling,
  type Filing,
  type OtherDocument,
} from "@/lib/import/filing";
import { isExpectedDebt } from "@/lib/import/loan";
import { shortenNumbers } from "@/lib/import/numbers";
import { continues, fit, fitDay, isDayWithin, isUnusual, startAmong, type Period } from "@/lib/import/periods";
import { roundingPayments, type FileRef } from "@/lib/import/statement";
import { asUser, rehearseAs, withDb, type Db } from "@/server/db/client";
import {
  accountNumbers,
  accounts,
  amortizationPlans,
  banks,
  borrowers,
  documents,
  dryRuns,
  expectedPensions,
  extraRepayments,
  flags,
  holdings,
  importLog,
  payments,
  statements,
  terms,
  trades,
  users,
  type NumberMark,
  type Part,
  type PreparedStatement,
} from "@/server/db/schema";
import { keepNumbers } from "./payment-numbers";

/** What became of a file, and where it goes. */
export interface Placed extends Filing {
  status: "filed" | "duplicate" | "pending";
}

type Result =
  | { status: "filed"; account: Account; firstDay: string; flags: FlagKind[] }
  | { status: "duplicate" }
  | { status: "pending"; reason: PendingReason };

interface Account {
  id: string;
  fileLabel: string;
  bank: string;
}

async function ownerId(): Promise<string> {
  const [owner] = await withDb((db) => db.select({ id: users.id }).from(users).where(eq(users.isOwner, true)));
  if (!owner) {
    throw new Error("Nobody has set up Pica yet");
  }
  return owner.id;
}

/** One at a time, or two files could both create the same account. */
const locked =
  <T>(step: (db: Db) => Promise<T>) =>
  async (db: Db) => {
    await db.execute(sql`SELECT pg_advisory_xact_lock(2)`);
    return step(db);
  };

/**
 * Only for what a route or the import has allowed: whoever asks, Postgres sees the owner. `actorId` is who asked, for the
 * change history, or null for what nobody does by hand.
 */
export const asOwner = async <T>(actorId: string | null, step: (db: Db) => Promise<T>): Promise<T> =>
  asUser(await ownerId(), locked(step), actorId);

/** The same, always undone. */
export const rehearse = async <T>(step: (db: Db) => Promise<T>): Promise<T> =>
  rehearseAs(await ownerId(), locked(step));

/**
 * The only way for Claude to change what is stored. The tools refuse a real import during a dry run; this is for one
 * that starts in between.
 */
export const importing = <T>(step: (db: Db) => Promise<T>): Promise<T> =>
  asOwner(null, async (db) => {
    if (await db.$count(dryRuns)) {
      throw new Error("Nothing is imported during a dry run");
    }
    return step(db);
  });

/** Where a document Pica knows belongs. Null for one that isn't settled, which can be read again. */
async function placeOf(db: Db, fileId: string, name: string): Promise<Placed | null> {
  const all = await db
    .select({
      status: documents.status,
      filedName: documents.filedName,
      filedFolder: documents.filedFolder,
      kind: statements.kind,
      firstDay: statements.firstDay,
      lastDay: statements.lastDay,
      label: accounts.fileLabel,
      bank: banks.name,
    })
    .from(documents)
    .leftJoin(statements, eq(statements.documentId, documents.id))
    .leftJoin(accounts, eq(accounts.id, statements.accountId))
    .leftJoin(banks, eq(banks.id, accounts.bankId))
    .where(eq(documents.onedriveId, fileId));
  const [document] = all;
  if (document?.status === "duplicate") {
    return { status: "duplicate", name, folder: DUPLICATES_FOLDER };
  }
  if (
    document?.status === "filed" &&
    document.bank &&
    document.label &&
    document.kind &&
    document.firstDay &&
    document.lastDay
  ) {
    const { bank, label, kind, firstDay, lastDay } = document;
    if (all.length > 1) {
      const labels = all.flatMap((each) => each.label ?? []);
      // Its accounts can have periods of their own: the file is for all of them.
      const first = all.flatMap((each) => each.firstDay ?? []).sort()[0] ?? firstDay;
      const last =
        all
          .flatMap((each) => each.lastDay ?? [])
          .sort()
          .at(-1) ?? lastDay;
      return { status: "filed", ...sharedFiling(bank, labels, { kind, firstDay: first, lastDay: last }) };
    }
    return { status: "filed", ...statementFiling(bank, label, { kind, firstDay, lastDay }) };
  }
  if (document?.status === "filed" && document.filedName && document.filedFolder) {
    return { status: "filed", name: document.filedName, folder: document.filedFolder };
  }
  return null;
}

/**
 * The same, but null for a purchase, sale or payout that was filed without its figures: back in the inbox, it is read
 * again.
 */
export async function settledPlaceOf(db: Db, fileId: string, name: string): Promise<Placed | null> {
  const hasNoFigures = and(
    eq(documents.onedriveId, fileId),
    eq(documents.status, "filed"),
    inArray(documents.kind, ["trade", "dividend"]),
    notExists(db.select({ id: trades.id }).from(trades).where(eq(trades.documentId, documents.id))),
  );
  return (await db.$count(documents, hasNoFigures)) > 0 ? null : placeOf(db, fileId, name);
}

/** Of the files in the inbox, those that only need to be moved, by ID. */
export const settledFiles = (files: FileRef[]): Promise<Map<string, Placed>> =>
  asOwner(null, async (db) => {
    const settled = new Map<string, Placed>();
    for (const { id, name } of files) {
      const place = await settledPlaceOf(db, id, name);
      if (place) {
        settled.set(id, place);
      }
    }
    return settled;
  });

export async function saveDocument(
  db: Db,
  file: FileRef,
  fingerprint: string | null,
  status: Placed["status"],
  reason: PendingReason | null,
  other: { kind: OtherKind; filedName: string; filedFolder: string } | null = null,
): Promise<string> {
  const none = { kind: null, filedName: null, filedFolder: null };
  const values = { name: shortenNumbers(file.name), folder: INBOX, status, reason, fingerprint, ...(other ?? none) };
  const [known] = await db.update(documents).set(values).where(eq(documents.onedriveId, file.id)).returning({
    id: documents.id,
  });
  const [document] = known
    ? [known]
    : await db
        .insert(documents)
        .values({ ...values, onedriveId: file.id })
        .returning({ id: documents.id });
  if (!document) {
    throw new Error("The document wasn't saved");
  }
  await db.insert(importLog).values({ documentId: document.id, event: status, reason });
  return document.id;
}

/** The steps of an import, for a transaction that is kept or, in a dry run's report, undone. */
export async function setAsideIn(
  db: Db,
  file: FileRef,
  reason: PendingReason,
  fingerprint: string | null,
): Promise<Placed> {
  const settled = await placeOf(db, file.id, file.name);
  if (settled) {
    return settled;
  }
  await saveDocument(db, file, fingerprint, "pending", reason);
  return { status: "pending", name: file.name, folder: PENDING_FOLDER };
}

/** Puts a file aside until a person has done something. One that is already imported stays so. */
export const setAside = (file: FileRef, reason: PendingReason, fingerprint: string | null = null): Promise<Placed> =>
  importing((db) => setAsideIn(db, file, reason, fingerprint));

/** What marks the second of a depot and its cash account that have the same number. */
export const shared = (fingerprint: string) => `${fingerprint}:shared`;

export async function fileOtherIn(
  db: Db,
  file: FileRef,
  document: OtherDocument,
  fingerprint: string | null,
): Promise<Placed> {
  const settled = await placeOf(db, file.id, file.name);
  if (settled) {
    return settled;
  }
  const found = fingerprint
    ? await db
        .select({ bank: banks.name, fileLabel: accounts.fileLabel, type: accounts.type })
        .from(accountNumbers)
        .innerJoin(accounts, eq(accounts.id, accountNumbers.accountId))
        .innerJoin(banks, eq(banks.id, accounts.bankId))
        .where(inArray(accountNumbers.fingerprint, [fingerprint, shared(fingerprint)]))
    : [];
  // A depot and its cash account can have the same number.
  const isAboutDepot = ["trade", "dividend", "cost_information"].includes(document.kind);
  const account = found.find(({ type }) => (type === "securities") === isAboutDepot) ?? found[0];
  const place = otherFiling(document, account ?? null, file.name);
  await saveDocument(db, file, null, "filed", null, {
    kind: document.kind,
    filedName: place.name,
    filedFolder: place.folder,
  });
  return { status: "filed", ...place };
}

/** Files a document without a figure to check, next to its account if `fingerprint` is that of a number Pica has. */
export const fileOther = (...file: [FileRef, OtherDocument, fingerprint: string | null]): Promise<Placed> =>
  importing((db) => fileOtherIn(db, ...file));

const statementsOf = (db: Db, accountId: string) =>
  db
    .select({
      kind: statements.kind,
      firstDay: statements.firstDay,
      lastDay: statements.lastDay,
      opening: statements.opening,
      closing: statements.closing,
      repayment: terms.repayment,
      dueDay: terms.dueDay,
    })
    .from(statements)
    .leftJoin(terms, eq(terms.statementId, statements.id))
    .where(eq(statements.accountId, accountId));

/** Those with two balances, which others can go on from. */
const periodsIn = (all: (Omit<Period, "opening"> & { opening: string | null })[]): Period[] =>
  all.flatMap(({ opening, ...rest }) => (opening === null ? [] : [{ ...rest, opening }]));

/** What can hold positions: a depot, a pension account or life insurance in funds, or what the import couldn't place. */
export const WITH_HOLDINGS: readonly AccountType[] = ["securities", "pension", "life_insurance", "other"];
/** What can have a document that only says what it is worth. */
const WITH_VALUE: readonly AccountType[] = ["pension_fund", "life_insurance", "pension", "other"];
const WITH_DEBT: readonly AccountType[] = ["mortgage", "loan", "other"];
const CAN_HAVE = { holdings: WITH_HOLDINGS, value: WITH_VALUE, loan: WITH_DEBT };
/** Whether an account can have such a statement, if only the last digits say that it is the same. */
function isLikely(type: AccountType, { kind }: PreparedStatement): boolean {
  if (kind === "movements") {
    return type !== "securities";
  }
  return CAN_HAVE[kind].includes(type);
}

/** What a depot shares its number with at some banks, but never is: see `withOwnNumbers`. */
const isDepot = ({ kind, type }: PreparedStatement) => kind === "holdings" && ["securities", "other"].includes(type);

/** The account a number belongs to, and whether that can't be the statement's: one is a depot, the other has payments. */
async function accountOf(db: Db, fingerprint: string, statement: PreparedStatement) {
  const [account] = await db
    .select({ id: accounts.id, type: accounts.type })
    .from(accountNumbers)
    .innerJoin(accounts, eq(accounts.id, accountNumbers.accountId))
    .where(eq(accountNumbers.fingerprint, fingerprint));
  if (!account) {
    return null;
  }
  const kinds = (await statementsOf(db, account.id)).map(({ kind }) => kind);
  const isOther = isDepot(statement)
    ? !kinds.includes("holdings") &&
      (account.type === "other" ? kinds.includes("movements") : !WITH_HOLDINGS.includes(account.type))
    : statement.kind === "movements" && account.type === "securities" && !kinds.includes("movements");
  return { id: account.id, isOther };
}

/** Whether the value of a depot includes money on an account without a number of its own. */
async function countsCash(db: Db, accountId: string): Promise<boolean> {
  const isCounted = and(
    eq(statements.accountId, accountId),
    eq(holdings.class, "cash"),
    isNull(holdings.ownAccount),
    ne(holdings.value, "0"),
  );
  const [found] = await db
    .select({ id: holdings.id })
    .from(holdings)
    .innerJoin(statements, eq(statements.id, holdings.statementId))
    .where(isCounted)
    .limit(1);
  return found !== undefined;
}

const sharedMark = (number: NumberMark): NumberMark => ({ ...number, fingerprint: shared(number.fingerprint) });

/**
 * The statement without the numbers of a depot's cash account, or of a cash account's depot. If it has no other, both
 * have the same number, and the second gets a mark of its own. Null if the depot's value includes cash, as that would
 * count twice.
 */
async function withOwnNumbers(db: Db, statement: PreparedStatement): Promise<PreparedStatement | null> {
  if (!isDepot(statement) && statement.kind !== "movements") {
    return statement;
  }
  const own: NumberMark[] = [];
  const others: { number: NumberMark; accountId: string }[] = [];
  for (const number of statement.numbers) {
    const account = await accountOf(db, number.fingerprint, statement);
    const second = await accountOf(db, sharedMark(number).fingerprint, statement);
    if (second && !second.isOther) {
      own.push(sharedMark(number));
    } else if (account?.isOther) {
      others.push({ number, accountId: account.id });
    } else {
      own.push(number);
    }
  }
  const [first] = others;
  if (!first) {
    return { ...statement, numbers: own };
  }
  if (own[0]) {
    const isFirstGone = first.number === statement.numbers[0];
    return { ...statement, numbers: own, lastDigits: isFirstGone ? own[0].end : statement.lastDigits };
  }
  const isCashCounted =
    statement.kind === "holdings"
      ? statement.holdings.some((each) => each.class === "cash" && !each.ownAccount && Number(each.value) !== 0)
      : await countsCash(db, first.accountId);
  return isCashCounted ? null : { ...statement, numbers: others.map(({ number }) => sharedMark(number)) };
}

/**
 * The account a statement is for, null if Pica has none yet, or "unclear" if several fit. `ruledOut`: somebody said that
 * its new number isn't that of these accounts, null for the one it seemed to belong to.
 */
async function findAccount(
  db: Db,
  statement: PreparedStatement,
  ruledOut: (string | null)[],
): Promise<{ account: Account; isNewNumber: boolean } | "unclear" | null> {
  const columns = { id: accounts.id, fileLabel: accounts.fileLabel, bank: banks.name };
  const only = (found: Account[], isNewNumber: boolean) => {
    const [account, other] = found;
    if (other) {
      return "unclear";
    }
    return account ? { account, isNewNumber } : null;
  };

  const fingerprints = [...new Set(statement.numbers.map(({ fingerprint }) => fingerprint))];
  const withNumber = await db
    .select({ ...columns, fingerprint: accountNumbers.fingerprint })
    .from(accountNumbers)
    .innerJoin(accounts, eq(accounts.id, accountNumbers.accountId))
    .innerJoin(banks, eq(banks.id, accounts.bankId))
    .where(inArray(accountNumbers.fingerprint, fingerprints));
  const isNumberMissing = withNumber.length < fingerprints.length;
  // Then a known number is another account's, printed too.
  const isPossible = ({ id }: Account) => !isNumberMissing || !ruledOut.includes(id);
  if (isNumberMissing && (ruledOut.includes(null) || !withNumber.every(isPossible))) {
    return null;
  }
  if (withNumber.length > 0) {
    const found = new Map(withNumber.map(({ fingerprint: _, ...account }) => [account.id, account]));
    // The unknown number can be another account's, such as where interest is paid to.
    return only([...found.values()], isNumberMissing);
  }

  const atBank = await db
    .select({
      ...columns,
      type: accounts.type,
      lastDigits: accounts.lastDigits,
      numbers: db.$count(accountNumbers, eq(accountNumbers.accountId, accounts.id)),
    })
    .from(accounts)
    .innerJoin(banks, eq(banks.id, accounts.bankId))
    .where(and(eq(accounts.currency, statement.currency), isBank(statement.bank)));
  const endsAlike = ({ type, lastDigits }: (typeof atBank)[number]) =>
    isLikely(type, statement) && lastDigits.slice(-4) === statement.lastDigits.slice(-4);
  // A card and a bank account can end in the same digits.
  const isSameSort = ({ type }: (typeof atBank)[number]) =>
    [type, statement.type].includes("other") || (type === "card") === (statement.type === "card");
  const isOnlyDigits = fingerprints.length === 0;
  // With a number Pica hasn't seen: until now only the last digits were printed, or the bank changed the number.
  const likely: Account[] = [];
  let isNewNumber = !isOnlyDigits;
  for (const account of atBank.filter(isPossible)) {
    const all = await statementsOf(db, account.id);
    // An empty account would fit after every other empty one.
    const goesOn =
      statement.kind === "movements" &&
      Number(statement.opening) !== 0 &&
      periodsIn(all).some((before) => continues(before, statement));
    const fitsDigits = endsAlike(account) && (isSameSort(account) || goesOn);
    if (isOnlyDigits ? fitsDigits : goesOn || (account.numbers === 0 && fitsDigits)) {
      likely.push(account);
      // All its imports were taken back, and its numbers with them.
      isNewNumber &&= all.length > 0;
    }
  }
  return only(likely, isNewNumber);
}

export const isBank = (name: string) => eq(sql`lower(${banks.name})`, name.toLowerCase());

/**
 * The number that says which account a new one is. Any other on its statement can be another account's: somebody is asked
 * about it when it comes again. A known one is another account's.
 */
async function ownNumber(db: Db, { numbers }: PreparedStatement) {
  const fingerprints = numbers.map(({ fingerprint }) => fingerprint);
  const taken = await db
    .select({ fingerprint: accountNumbers.fingerprint })
    .from(accountNumbers)
    .where(inArray(accountNumbers.fingerprint, fingerprints));
  return numbers.find((number) => !taken.some(({ fingerprint }) => fingerprint === number.fingerprint));
}

async function addAccount(db: Db, statement: PreparedStatement): Promise<Account> {
  const { bank: name, type, currency } = statement;
  const own = await ownNumber(db, statement);
  // Those of the reading are the first number's.
  const lastDigits = own && own !== statement.numbers[0] ? own.end : statement.lastDigits;
  const [known] = await db.select({ id: banks.id, name: banks.name }).from(banks).where(isBank(name));
  const [bank] = known
    ? [known]
    : await db.insert(banks).values({ name }).returning({ id: banks.id, name: banks.name });
  if (!bank) {
    throw new Error("The bank wasn't saved");
  }
  const taken = await db.select({ label: accounts.fileLabel }).from(accounts).where(eq(accounts.bankId, bank.id));
  const isFree = (digits: string) => !taken.some(({ label }) => label === fileLabel(type, digits, currency));
  // More digits only if two accounts would look the same.
  const digits = [4, 6, 8].map((count) => lastDigits.slice(-count)).find(isFree);
  // A count if there are no digits, such as two people at the same pension fund, or if many parts of an account share them.
  const end = lastDigits.slice(-4);
  const canCount = !lastDigits || statement.isPart;
  const inLabel = digits ?? (canCount ? [end, taken.length + 1].filter(Boolean).join("-") : undefined);
  if (inLabel === undefined) {
    throw new Error("Two accounts would have the same folder");
  }
  const [account] = await db
    .insert(accounts)
    .values({
      bankId: bank.id,
      type,
      lastDigits: digits ?? end,
      currency,
      fileLabel: fileLabel(type, inLabel, currency),
    })
    .returning({ id: accounts.id, fileLabel: accounts.fileLabel });
  if (!account) {
    throw new Error("The account wasn't saved");
  }
  return { ...account, bank: bank.name };
}

/** Whether a statement fits all others of the account, of its kind and of any other. */
function fitStatement(statement: PreparedStatement, all: Awaited<ReturnType<typeof statementsOf>>) {
  if (statement.kind !== "movements") {
    return fitDay(statement, all);
  }
  const result = fit(statement, periodsIn(all));
  return result === "fits"
    ? fitDay(
        statement,
        all.filter(({ kind }) => kind !== "movements"),
      )
    : result;
}

const isOfFile = (db: Db, file: FileRef) =>
  inArray(
    statements.documentId,
    db.select({ id: documents.id }).from(documents).where(eq(documents.onedriveId, file.id)),
  );

async function judge(db: Db, read: PreparedStatement): Promise<Result> {
  let statement = read;
  const wasOther = await db
    .select({ accountId: flags.accountId })
    .from(flags)
    .innerJoin(documents, eq(documents.id, flags.documentId))
    .where(and(eq(documents.onedriveId, statement.file.id), eq(flags.answer, "other_account")));
  const ruledOut = wasOther.map(({ accountId }) => accountId);
  const found = await findAccount(db, statement, ruledOut);
  if (found === "unclear") {
    return { status: "pending", reason: "unclear_account" };
  }
  if (!found) {
    return {
      status: "filed",
      account: await addAccount(db, statement),
      firstDay: statement.firstDay,
      flags: [
        "new_account",
        ...(statement.kind !== "movements" && isUnusual(statement, []) ? (["unusual"] as const) : []),
      ],
    };
  }
  // Two accounts of one document can't be the same.
  if (await db.$count(statements, and(eq(statements.accountId, found.account.id), isOfFile(db, statement.file)))) {
    return { status: "pending", reason: "unclear_account" };
  }
  let all = await statementsOf(db, found.account.id);
  if (read.kind === "movements") {
    // A longer statement takes the place of one that only had the balance of a day.
    all = all.filter(({ opening, ...rest }) => opening === null || !isDayWithin({ ...rest, opening }, read));
    if (read.isStartPrinted === false) {
      statement = { ...read, firstDay: startAmong(read, periodsIn(all)) };
    }
  }
  const existing = periodsIn(all);
  const result = fitStatement(statement, all);
  if (result === "duplicate") {
    return { status: "duplicate" };
  }
  if (result !== "fits") {
    return { status: "pending", reason: result };
  }
  // Between movements, the payments explain every change.
  const hasDayValues = statement.kind !== "movements" || all.some(({ kind }) => kind !== "movements");
  const loan =
    statement.kind === "loan"
      ? { ...statement, repayment: statement.terms.repayment ?? null, dueDay: statement.terms.dueDay ?? null }
      : null;
  const plans = loan
    ? await db.select().from(amortizationPlans).where(eq(amortizationPlans.accountId, found.account.id))
    : [];
  const extras = loan
    ? await db.select().from(extraRepayments).where(eq(extraRepayments.accountId, found.account.id))
    : [];
  const isAfterGap =
    statement.kind === "movements" &&
    existing.some(({ lastDay }) => lastDay <= statement.firstDay) &&
    !existing.some((before) => continues(before, statement));
  return {
    status: "filed",
    account: found.account,
    firstDay: statement.firstDay,
    flags: [
      ...(found.isNewNumber ? (["new_number"] as const) : []),
      ...(isAfterGap ? (["gap_before"] as const) : []),
      ...(loan && !isExpectedDebt(loan, all, plans, extras) ? (["unexpected_debt"] as const) : []),
      ...(!loan && hasDayValues && isUnusual(statement, all) ? (["unusual"] as const) : []),
    ],
  };
}

const MISFITS_PER_DAY = 20;

/**
 * Whether so many statements contradicted Pica's in the last 24 hours that somebody could be guessing balances with a
 * stolen key: whether one fits is all that the answers tell.
 */
export async function hasTooManyMisfitsIn(db: Db): Promise<boolean> {
  const since = new Date(Date.now() - 86_400_000);
  const reasons: PendingReason[] = ["same_period_differs", "overlaps", "does_not_continue"];
  const isMisfit = and(gt(importLog.createdAt, since), inArray(importLog.reason, reasons));
  return (await db.$count(importLog, isMisfit)) >= MISFITS_PER_DAY;
}
export const TOO_MANY_MISFITS = {
  status: "stop",
  message: "Too many statements didn't fit today. Leave the remaining files where they are, and report this.",
} as const;
export const hasTooManyMisfits = (): Promise<boolean> => asOwner(null, hasTooManyMisfitsIn);

/** The file all statements of a document come from. */
export function fileOf([first]: { file: FileRef }[]): FileRef {
  if (!first) {
    throw new Error("A document without a statement");
  }
  return first.file;
}

/** Nothing of a document counts. Thrown to undo what its other accounts got already. */
class NotFiled extends Error {
  constructor(readonly reason: PendingReason | null) {
    super("The document isn't filed");
  }
}

/**
 * Imports a document, all its statements or none. Those Pica has already don't count again. `text`: the document's, or
 * null in a dry run, which doesn't keep it.
 */
export async function importStatementsIn(
  db: Db,
  parts: Part[],
  fingerprint: string,
  text: string | null,
): Promise<Placed> {
  const file = fileOf(parts.map(({ statement }) => statement));
  const settled = await placeOf(db, file.id, file.name);
  if (settled) {
    return settled;
  }
  const isFile = and(eq(documents.fingerprint, fingerprint), eq(documents.status, "filed"));
  const isKnown = (await db.$count(documents, isFile)) > 0;
  try {
    return await db.transaction(async (step) => {
      if (isKnown) {
        throw new NotFiled(null);
      }
      const documentId = await saveDocument(step, file, fingerprint, "filed", null);
      for (const { statement: read, doubts } of parts) {
        const statement = await withOwnNumbers(step, read);
        if (!statement) {
          throw new NotFiled("unclear_account");
        }
        const result = await judge(step, statement);
        if (result.status === "pending") {
          throw new NotFiled(result.reason);
        }
        if (result.status === "filed") {
          await addStatement(step, documentId, statement, result, doubts);
        }
      }
      const place = await placeOf(step, file.id, file.name);
      if (!place) {
        throw new NotFiled(null);
      }
      if (text !== null) {
        await keepNumbers(step, documentId, text);
      }
      return place;
    });
  } catch (error) {
    if (!(error instanceof NotFiled)) {
      throw error;
    }
    const status = error.reason ? "pending" : "duplicate";
    await saveDocument(db, file, fingerprint, status, error.reason);
    return { status, name: file.name, folder: error.reason ? PENDING_FOLDER : DUPLICATES_FOLDER };
  }
}

async function addStatement(
  db: Db,
  documentId: string,
  statement: PreparedStatement,
  result: Extract<Result, { status: "filed" }>,
  doubts: FlagKind[],
) {
  const { account, firstDay } = result;
  const { kind, lastDay, opening, closing, printedName } = statement;
  const newNumber = result.flags.includes("new_account") ? await ownNumber(db, statement) : null;
  const marks = newNumber ? [newNumber] : statement.numbers;
  const printed = marks.map(({ fingerprint }) => fingerprint);
  if (printed.length > 0) {
    await db
      .insert(accountNumbers)
      .values(
        marks.map(({ fingerprint, end }) => ({
          ...{ fingerprint, documentId },
          accountId: account.id,
          lastDigits: end || null,
        })),
      )
      .onConflictDoNothing();
  }
  // Without those of another account.
  const own = await db
    .select({ fingerprint: accountNumbers.fingerprint })
    .from(accountNumbers)
    .where(and(eq(accountNumbers.accountId, account.id), inArray(accountNumbers.fingerprint, printed)));
  const numbers = own.map(({ fingerprint }) => fingerprint);
  const [added] = await db
    .insert(statements)
    .values({ accountId: account.id, documentId, kind, firstDay, lastDay, opening, closing, printedName, numbers })
    .returning({ id: statements.id });
  if (!added) {
    throw new Error("The statement wasn't saved");
  }
  if (statement.kind === "holdings" && statement.holdings.length > 0) {
    await db
      .insert(holdings)
      .values(statement.holdings.map((holding, position) => ({ ...holding, position, statementId: added.id })));
  }
  if (
    statement.kind !== "holdings" &&
    statement.terms &&
    Object.values(statement.terms).some((figure) => figure !== null)
  ) {
    await db.insert(terms).values({ ...statement.terms, statementId: added.id });
  }
  if (statement.kind === "loan" && statement.borrowers.length > 0) {
    await db.insert(borrowers).values(
      statement.borrowers.map(({ name, share }, position) => ({
        ...{ name, ...share, position },
        statementId: added.id,
      })),
    );
  }
  if (statement.expectedPensions.length > 0) {
    await db
      .insert(expectedPensions)
      .values(statement.expectedPensions.map((expected) => ({ ...expected, statementId: added.id })));
  }
  const allPayments = statement.kind === "movements" ? [...statement.payments, ...roundingPayments(statement)] : [];
  if (allPayments.length > 0) {
    await db
      .insert(payments)
      .values(allPayments.map((payment, position) => ({ ...payment, position, statementId: added.id })));
  }
  // One question is enough about a value or a debt: both ask to compare it with the file.
  const isAsked =
    (statement.kind === "value" && result.flags.includes("unusual")) || result.flags.includes("unexpected_debt");
  for (const kind of [...result.flags, ...(isAsked ? [] : doubts)]) {
    // After an undone import, the same question can still be open.
    const isAbout = or(eq(flags.accountId, account.id), isNull(flags.accountId));
    const isOpen = and(eq(flags.documentId, documentId), isAbout, eq(flags.kind, kind), isNull(flags.answer));
    if (!(await db.$count(flags, isOpen))) {
      await db.insert(flags).values({ documentId, accountId: account.id, kind });
    }
  }
}

/**
 * Imports the statements whose document has proved them. Nothing that contradicts what Pica has ever counts. Null if too
 * many didn't fit today.
 */
export const importStatements = (...document: [Part[], fingerprint: string, text: string]): Promise<Placed | null> =>
  importing(async (db) => ((await hasTooManyMisfitsIn(db)) ? null : importStatementsIn(db, ...document)));

/**
 * Notes where Claude moved a file. Returns where it belongs instead if that isn't right, or null for a file Pica
 * doesn't know. Aside, a file may have got another name, if its own was taken; one that is only filed, a number.
 */
export const confirmMove = (file: FileRef, folder: string): Promise<Placed | "done" | null> =>
  importing(async (db) => {
    const [document] = await db
      .select({ id: documents.id, name: documents.name, folder: documents.folder, kind: documents.kind })
      .from(documents)
      .where(eq(documents.onedriveId, file.id));
    if (!document) {
      return null;
    }
    const place = (await placeOf(db, file.id, file.name)) ?? {
      status: "pending",
      name: file.name,
      folder: PENDING_FOLDER,
    };
    const isNamedRight = file.name === place.name || (document.kind !== null && isNumbered(file.name, place.name));
    if (folder !== place.folder || !isNamedRight) {
      return place;
    }
    const name = shortenNumbers(file.name);
    if (document.folder !== folder || document.name !== name) {
      await db.update(documents).set({ name, folder }).where(eq(documents.id, document.id));
      await db.insert(importLog).values({ documentId: document.id, event: "moved" });
    }
    return "done";
  });

/**
 * Takes over the names that documents got in OneDrive after they were filed, so that one that comes back into the
 * inbox keeps its own. Statements are always named by Pica. The day a name starts with stays, as it says what year a
 * document is about.
 */
export const takeOverNames = (files: FileRef[]): Promise<void> =>
  importing(async (db) => {
    const names = new Map(files.map((file) => [file.id, shortenNumbers(file.name)]));
    const filed = await db
      .select({ id: documents.id, fileId: documents.onedriveId, name: documents.name, filedName: documents.filedName })
      .from(documents)
      .where(
        and(inArray(documents.onedriveId, [...names.keys()]), eq(documents.status, "filed"), isNotNull(documents.kind)),
      );
    for (const { id, fileId, name: known, filedName } of filed) {
      const name = names.get(fileId);
      const day = filedName?.slice(0, "2026-01-01".length);
      if (!name || !day || !name.startsWith(`${day} `) || name === known) {
        continue;
      }
      await db.update(documents).set({ name, filedName: name }).where(eq(documents.id, id));
      await db.insert(importLog).values({ documentId: id, event: "renamed" });
    }
  });
