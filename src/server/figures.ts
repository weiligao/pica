/** What the pages show of statements and payments. Everyone who signs in sees all of it. */
import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  max,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { coveredDays, missingRanges } from "@/lib/import/missing";
import { isListedAsMissing, isSettled } from "@/lib/import/settled";
import { inOrder } from "@/lib/pensions";
import { joined } from "@/lib/questions";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { isCompanyExpense, partsOfSalaries } from "@/server/company-expenses";
import { asUser, type Db } from "@/server/db/client";
import {
  absences,
  accountNumbers,
  accounts,
  banks,
  borrowers,
  companyExpenses,
  documents,
  expectedPensions,
  flags,
  holdingClasses,
  holdings,
  importLog,
  instruments,
  payeeCategories,
  paymentCategories,
  payments,
  statements,
  terms,
  trades,
  users,
} from "@/server/db/schema";
import { classOfHolding, isEtf } from "@/server/holdings";
import { partsOfPayments } from "@/server/property-payments";
import { broughtBy, statementsByNumberOf } from "@/server/import/new-number";

/** What `accountName` and `accountLine` need. */
export const account = {
  id: accounts.id,
  bank: banks.name,
  type: accounts.type,
  lastDigits: accounts.lastDigits,
  currency: accounts.currency,
  name: accounts.name,
};
const file = { id: documents.id, onedriveId: documents.onedriveId, name: documents.name };
const today = () => new Date().toISOString().slice(0, 10);
const days = { firstDay: statements.firstDay, lastDay: statements.lastDay };
const period = { kind: statements.kind, ...days };

/** Newest first. */
export const statementsOf = (userId: string, accountId: string) =>
  asUser(userId, (db) =>
    db
      .select({
        id: statements.id,
        ...period,
        opening: statements.opening,
        closing: statements.closing,
        printedName: statements.printedName,
      })
      .from(statements)
      .where(eq(statements.accountId, accountId))
      .orderBy(desc(statements.lastDay), desc(statements.firstDay)),
  );

/** What an account held on the day of a statement, the largest value first. Empty for a statement of payments. */
export const holdingsOf = (userId: string, statementId: string) =>
  asUser(userId, (db) =>
    db
      .select({ ...getTableColumns(holdings), class: classOfHolding, isEtf })
      .from(holdings)
      .leftJoin(holdingClasses, eq(holdingClasses.isin, holdings.isin))
      .leftJoin(instruments, eq(instruments.isin, holdings.isin))
      .where(eq(holdings.statementId, statementId))
      .orderBy(desc(holdings.value), asc(holdings.position)),
  );

/** What a statement of a value says besides it, or null. */
export const termsOf = (userId: string, statementId: string) =>
  asUser(userId, async (db) => {
    const [found] = await db
      .select({
        paidIn: terms.paidIn,
        allowances: terms.allowances,
        interest: terms.interest,
        surplus: terms.surplus,
      })
      .from(terms)
      .where(eq(terms.statementId, statementId));
    return found ?? null;
  });

/** What a document says about a loan besides the debt, and who owes it, in the order printed. */
export const loanOf = (userId: string, statementId: string) =>
  asUser(userId, async (db) => {
    const [found] = await db
      .select({
        rate: terms.rate,
        rateKind: terms.rateKind,
        margin: terms.margin,
        fixedUntil: terms.fixedUntil,
        interest: terms.interest,
        interestFrom: terms.interestFrom,
        interestTo: terms.interestTo,
        repayment: terms.repayment,
        fees: terms.fees,
        amountDue: terms.amountDue,
        dueDay: terms.dueDay,
      })
      .from(terms)
      .where(eq(terms.statementId, statementId));
    const owedBy = await db
      .select({
        id: borrowers.id,
        name: borrowers.name,
        numerator: borrowers.numerator,
        denominator: borrowers.denominator,
      })
      .from(borrowers)
      .where(eq(borrowers.statementId, statementId))
      .orderBy(asc(borrowers.position));
    return { terms: found ?? null, borrowers: owedBy };
  });

/** What an account's latest document with expected pensions says, or the given statement's. The lowest age first. */
export const expectedPensionsOf = (userId: string, accountId: string, statementId?: string) =>
  asUser(userId, async (db) => {
    const all = await db
      .select({
        id: expectedPensions.id,
        statementId: statements.id,
        day: statements.lastDay,
        ageMonths: expectedPensions.ageMonths,
        isRegularAge: expectedPensions.isRegularAge,
        scenario: expectedPensions.scenario,
        rate: expectedPensions.rate,
        pension: expectedPensions.pension,
        per: expectedPensions.per,
        capital: expectedPensions.capital,
      })
      .from(expectedPensions)
      .innerJoin(statements, eq(statements.id, expectedPensions.statementId))
      .where(and(eq(statements.accountId, accountId), statementId ? eq(statements.id, statementId) : undefined))
      .orderBy(desc(statements.lastDay), desc(statements.id));
    return inOrder(all.filter((expected) => expected.statementId === all[0]?.statementId));
  });

/** The same for every account that has some, by its ID. */
export const allExpectedPensions = (userId: string) =>
  asUser(userId, async (db) => {
    const all = await db
      .select({
        accountId: statements.accountId,
        statementId: statements.id,
        ageMonths: expectedPensions.ageMonths,
        scenario: expectedPensions.scenario,
        rate: expectedPensions.rate,
        pension: expectedPensions.pension,
        per: expectedPensions.per,
        capital: expectedPensions.capital,
      })
      .from(expectedPensions)
      .innerJoin(statements, eq(statements.id, expectedPensions.statementId))
      .orderBy(desc(statements.lastDay), desc(statements.id));
    return new Map(
      [...Map.groupBy(all, ({ accountId }) => accountId)].map(([accountId, ofAccount]) => [
        accountId,
        inOrder(ofAccount.filter(({ statementId }) => statementId === ofAccount[0]?.statementId)),
      ]),
    );
  });

/** Which statements of an account are missing, and which somebody said don't exist. Oldest first. */
export const missingOf = (userId: string, accountId: string, day = today()) =>
  asUser(userId, async (db) => {
    const noted = await db
      .select({ id: absences.id, firstDay: absences.firstDay, lastDay: absences.lastDay })
      .from(absences)
      .where(eq(absences.accountId, accountId))
      .orderBy(asc(absences.firstDay));
    const periods = await db.select(period).from(statements).where(eq(statements.accountId, accountId));
    return { missing: missingRanges(coveredDays(periods), noted, day), absences: noted };
  });

/** One statement with its payments in the order printed, or null. */
export const statementWithPayments = (userId: string, statementId: string) =>
  asUser(userId, async (db) => {
    const [statement] = await db
      .select({
        ...period,
        opening: statements.opening,
        closing: statements.closing,
        numbers: statements.numbers,
        account,
        document: {
          id: documents.id,
          onedriveId: documents.onedriveId,
          name: documents.name,
          folder: documents.folder,
        },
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
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        text: payments.text,
        payee: payments.payee,
        category: categoryOfPayment,
        isCompanyExpense,
      })
      .from(payments)
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(eq(payments.statementId, statementId))
      .orderBy(asc(payments.position));
    const parts = await partsOfSalaries(db);
    const ofProperties = await partsOfPayments(db, eq(payments.statementId, statementId));
    // Somebody said that a number new to Pica is this account's. If not, these statements go with it.
    const [confirmed] = await db
      .select({ flagId: flags.id, documentId: flags.documentId })
      .from(flags)
      .innerJoin(
        accountNumbers,
        and(eq(accountNumbers.documentId, flags.documentId), isAboutAccount(accountNumbers.accountId)),
      )
      .where(
        and(
          eq(flags.kind, "new_number"),
          eq(flags.answer, "same_account"),
          inArray(accountNumbers.fingerprint, statement.numbers),
        ),
      );
    const withNumber = confirmed ? await statementsByNumberOf(db, confirmed.documentId, statement.account.id) : [];
    const isOne = withNumber.some(({ documentId }) => documentId === statement.document.id);
    const sameDocument = eq(statements.documentId, statement.document.id);
    return {
      ...statement,
      /** Whether its document has statements of other accounts, too. */
      isShared: (await db.$count(statements, sameDocument)) > 1,
      payments: ofStatement.map((payment) => ({
        ...payment,
        repaidPart: parts.get(payment.id) ?? null,
        properties: ofProperties.get(payment.id) ?? [],
      })),
      newNumber: confirmed && isOne ? { flagId: confirmed.flagId, statements: withNumber } : null,
    };
  });

/** Questions of before are about their document's only account. */
const isAboutAccount = (accountId: AnyPgColumn) => or(eq(flags.accountId, accountId), isNull(flags.accountId));

/** What a person should look at: open questions, files that wait, and accounts with missing statements. Oldest first. */
export const toCheck = (userId: string, day = today()) =>
  asUser(userId, async (db) => {
    const open = await db
      .select({
        id: flags.id,
        kind: flags.kind,
        account,
        holderId: accounts.holderId,
        statementKind: statements.kind,
        ...days,
        opening: statements.opening,
        closing: statements.closing,
        printedName: statements.printedName,
        statementId: statements.id,
        document: { ...file, folder: documents.folder },
      })
      .from(flags)
      .innerJoin(documents, eq(documents.id, flags.documentId))
      // None for a document whose figures were taken back: then there is nothing left to ask.
      .innerJoin(statements, and(eq(statements.documentId, documents.id), isAboutAccount(statements.accountId)))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .where(isNull(flags.answer))
      .orderBy(asc(flags.createdAt), asc(flags.id));
    const around = await db
      .select({
        id: statements.id,
        accountId: statements.accountId,
        ...period,
        opening: statements.opening,
        closing: statements.closing,
        hasPayments: exists(db.select().from(payments).where(eq(payments.statementId, statements.id))).mapWith(Boolean),
        isDoubted: exists(
          db
            .select()
            .from(flags)
            .where(
              and(
                eq(flags.documentId, statements.documentId),
                isAboutAccount(statements.accountId),
                eq(flags.kind, "unproven"),
                isNull(flags.answer),
              ),
            ),
        ).mapWith(Boolean),
      })
      .from(statements)
      .where(inArray(statements.accountId, [...new Set(open.map((question) => question.account.id))]))
      .orderBy(asc(statements.lastDay), asc(statements.id));
    const all = await db
      .select({ account, holder: { id: users.id, name: users.name }, ...period })
      .from(statements)
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .leftJoin(users, eq(users.id, accounts.holderId))
      .orderBy(asc(accounts.createdAt), asc(accounts.id));
    const noted = await db.select().from(absences);
    const known = new Map(all.map((statement) => [statement.account.id, statement]));
    const missing = [...known].flatMap(([id, { account, holder }]) => {
      const ranges = missingRanges(
        coveredDays(all.filter((statement) => statement.account.id === id)),
        noted.filter(({ accountId }) => accountId === id),
        day,
      );
      return ranges.length > 0 ? [{ account, holder, ranges }] : [];
    });
    const questions = [];
    for (const question of open) {
      const { kind, document } = question;
      const ofAccount = around.filter(({ accountId }) => accountId === question.account.id);
      const asked = ofAccount.find(({ id }) => id === question.statementId);
      const ranges = missing.find((entry) => entry.account.id === question.account.id)?.ranges ?? [];
      if (
        (asked && isSettled(kind, asked, ofAccount)) ||
        (kind === "gap_before" && isListedAsMissing(question, ranges))
      ) {
        continue;
      }
      const isNumber = kind === "new_number";
      const withNumber = isNumber ? await statementsByNumberOf(db, document.id, question.account.id) : [];
      const brought = isNumber
        ? await db
            .select({ lastDigits: accountNumbers.lastDigits })
            .from(accountNumbers)
            .where(broughtBy(document.id, question.account.id))
            .orderBy(asc(accountNumbers.lastDigits))
        : [];
      questions.push({
        ...question,
        // What the same account had before and after, to compare.
        before: ofAccount.findLast(({ lastDay }) => lastDay < question.lastDay) ?? null,
        after: ofAccount.find(({ lastDay }) => lastDay > question.lastDay) ?? null,
        newDigits: brought.flatMap(({ lastDigits }) => lastDigits ?? []),
        // Came with the same number since.
        others: withNumber.filter(({ documentId }) => documentId !== document.id),
      });
    }
    const aboutTrades = await db
      .select({ id: flags.id, account, document: { ...file, folder: documents.folder } })
      .from(flags)
      .innerJoin(documents, eq(documents.id, flags.documentId))
      .innerJoin(accounts, eq(accounts.id, flags.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .where(
        and(isNull(flags.answer), inArray(flags.documentId, db.select({ documentId: trades.documentId }).from(trades))),
      )
      .orderBy(asc(flags.createdAt), asc(flags.id));
    const tradeQuestions = [];
    for (const question of aboutTrades) {
      const ofDocument = await db
        .select()
        .from(trades)
        .where(eq(trades.documentId, question.document.id))
        .orderBy(asc(trades.position));
      tradeQuestions.push({ ...question, trades: ofDocument });
    }
    const waiting = await db
      .select({ ...file, folder: documents.folder, reason: documents.reason })
      .from(documents)
      .where(eq(documents.status, "pending"))
      .orderBy(asc(documents.createdAt), asc(documents.id));
    return { questions: joined(questions), tradeQuestions, waiting, missing };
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

/**
 * Every file Claude has brought, by the day it is about, newest first: a statement's last one, or the one Pica put before
 * the name of another document when it was filed. Null, and last, without either.
 */
export const allDocuments = (userId: string) =>
  asUser(userId, (db) => {
    const lastDays = db
      .select({ documentId: statements.documentId, lastDay: max(statements.lastDay).as("last_day") })
      .from(statements)
      .groupBy(statements.documentId)
      .as("last_days");
    const day = sql<
      string | null
    >`coalesce(${lastDays.lastDay}::text, substring(${documents.filedName} from ${"^\\d{4}-\\d{2}-\\d{2}"}))`;
    return db
      .select({ ...file, status: documents.status, kind: documents.kind, createdAt: documents.createdAt, day })
      .from(documents)
      .leftJoin(lastDays, eq(lastDays.documentId, documents.id))
      .orderBy(sql`${day} DESC NULLS LAST`, desc(documents.createdAt), desc(documents.id));
  });

/** One file with its statements, one per account, and what happened to it, newest first; or null. */
export const documentWithLog = (userId: string, documentId: string) =>
  asUser(userId, async (db) => {
    const [document] = await db
      .select({
        ...file,
        folder: documents.folder,
        status: documents.status,
        reason: documents.reason,
        kind: documents.kind,
      })
      .from(documents)
      .where(eq(documents.id, documentId));
    if (!document) {
      return null;
    }
    const log = await db
      .select({ id: importLog.id, event: importLog.event, reason: importLog.reason, at: importLog.createdAt })
      .from(importLog)
      .where(eq(importLog.documentId, documentId))
      .orderBy(desc(importLog.id));
    const all = await db
      .select({ id: statements.id, account })
      .from(statements)
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .where(eq(statements.documentId, documentId))
      .orderBy(asc(accounts.fileLabel));
    const [depot] = await db
      .selectDistinct({ id: trades.accountId })
      .from(trades)
      .where(eq(trades.documentId, documentId));
    return { ...document, statements: all, depotId: depot?.id ?? null, log };
  });

/** What the documents of loans of these types ask for, the oldest first. Without the days, only the amount is known. */
export const interestNotices = (db: Db, types: ("mortgage" | "loan")[]) =>
  db
    .select({
      accountId: statements.accountId,
      currency: accounts.currency,
      interest: sql<string>`${terms.interest}`,
      amountDue: terms.amountDue,
      firstDay: terms.interestFrom,
      lastDay: terms.interestTo,
      dueDay: sql<string>`coalesce(${terms.dueDay}, ${terms.interestTo}, ${statements.lastDay})`,
    })
    .from(terms)
    .innerJoin(statements, eq(statements.id, terms.statementId))
    .innerJoin(accounts, eq(accounts.id, statements.accountId))
    .where(and(inArray(accounts.type, types), isNotNull(terms.interest)))
    .orderBy(asc(statements.lastDay), asc(statements.id));
