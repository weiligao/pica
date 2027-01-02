import "server-only";
import { and, eq, gt, lt, not, sql } from "drizzle-orm";
import { fromCents, printedCents } from "@/lib/import/amounts";
import { plainNumber, shortenNumbers } from "@/lib/import/numbers";
import { toBePrinted, type CheckedHoldings, type HoldingsReading } from "@/lib/import/holdings";
import { loanToBePrinted, type CheckedLoan, type LoanReading, type LoansReading } from "@/lib/import/loan";
import type { ExpectedPension } from "@/lib/import/pensions";
import { complete, exactClosing, type AccountReading, type AccountsReading } from "@/lib/import/statement";
import { documentKindOf, tradesToBePrinted, type CheckedTrade, type TradesReading } from "@/lib/import/trades";
import { worthOn, type ValueReading } from "@/lib/import/value";
import { hashOf, newToken } from "@/server/auth/secrets";
import { withDb } from "@/server/db/client";
import {
  uploads,
  type PreparedHoldings,
  type PreparedLoan,
  type PreparedStatement,
  type PreparedTrades,
  type PreparedValue,
} from "@/server/db/schema";
import { isPrinted, markOf, markOfName } from "./account-number";

const MINUTES = 10;
/** For one batch of files, with waiting for the hosting's bot check. */
const MINUTES_FOR_SEVERAL = 60;

function prepareAccount(reading: AccountReading | HoldingsReading | ValueReading | LoanReading) {
  const { currency, account_numbers, account_last_digits, holder_name, bank, account_type } = reading;
  const isByName = account_numbers.length === 0 && account_last_digits === null;
  const partName = ("part_name" in reading ? reading.part_name : null) ?? null;
  return {
    file: reading.file,
    bank,
    numbers: isByName
      ? [markOfName(holder_name ?? "", bank, account_type, currency)]
      : account_numbers.map((number) => markOf(number, currency, partName)),
    isByName,
    partName,
    isPart: partName !== null,
    lastDigits:
      account_last_digits ??
      plainNumber(account_numbers[0] ?? "")
        .replace(/\D/g, "")
        .slice(-8),
    type: account_type,
    currency,
    printedName: holder_name && shortenNumbers(holder_name),
    expectedPensions: ("expected_pensions" in reading ? (reading.expected_pensions ?? []) : []).map(toStored),
  };
}

const toStored = ({
  age_years,
  age_months,
  is_regular_age,
  scenario,
  rate,
  pension,
  per,
  capital,
}: ExpectedPension) => ({
  ageMonths: age_years * 12 + age_months,
  isRegularAge: is_regular_age,
  scenario,
  rate,
  pension,
  per: pension === null ? null : per,
  capital,
});

/** A checked reading as it is stored: without a full account number, also in the payments' texts. */
export function prepare(reading: AccountReading): PreparedStatement {
  const exact = exactClosing(reading);
  return {
    ...prepareAccount(reading),
    kind: "movements",
    ...complete(reading),
    lastDay: reading.period_end,
    beforeRounding: exact === reading.closing_balance ? null : exact,
    ...(reading.card_totals && { cardTotals: reading.card_totals.totals }),
    closing: reading.closing_balance,
    ...(reading.time_deposit && {
      terms: { rate: reading.time_deposit.rate, fixedUntil: reading.time_deposit.last_day },
    }),
    payments: reading.payments.map(({ date, amount, text, payee, category }) => ({
      day: date,
      amount,
      text: shortenNumbers(text),
      payee: payee && shortenNumbers(payee),
      category,
    })),
  };
}

/** The same for several accounts in one document. */
export const prepareAccounts = ({ file, bank, accounts }: AccountsReading): PreparedStatement[] =>
  accounts.map((account) => prepare({ ...account, file, bank }));

/** The same for what an account held on a day. */
export function prepareHoldings(reading: HoldingsReading, checked: CheckedHoldings): PreparedHoldings {
  const ownAccounts = reading.positions.flatMap(({ cash_account_number: number, currency }) =>
    number === null ? [] : [{ mark: markOf(number, currency), currency }],
  );
  return {
    ...prepareAccount(reading),
    kind: "holdings",
    firstDay: reading.date,
    lastDay: reading.date,
    opening: null,
    closing: checked.closing,
    holdings: reading.positions.map((position, i) => ({
      name: shortenNumbers(position.name),
      isin: position.isin,
      class: position.class,
      units: position.units,
      price: position.price,
      currency: position.currency,
      isPriceInPercent: position.price_in_percent,
      value: checked.values[i] ?? "0.00",
      accruedInterest: position.accrued_interest,
      purchasePrice: position.purchase_price,
      ownAccount: position.cash_account_number && plainNumber(position.cash_account_number).slice(-4),
    })),
    printed: { ...toBePrinted(reading), numbers: ownAccounts },
    isProven: checked.isProven,
    isConverted: checked.isConverted,
  };
}

/** The same for what an account was worth on a day. */
export function prepareValue(reading: ValueReading): PreparedValue {
  const { value, surplus, paid_in: paidIn, allowances, interest } = reading;
  return {
    ...prepareAccount(reading),
    kind: "value",
    firstDay: reading.date,
    lastDay: reading.date,
    opening: null,
    closing: worthOn(reading),
    terms: { paidIn, allowances, interest, surplus },
    figures: [value, surplus, paidIn, allowances, interest],
  };
}

/** The same for what was owed on a day. The debt is a negative balance, like any other. */
export function prepareLoan(reading: LoanReading, checked: CheckedLoan): PreparedLoan {
  return {
    ...prepareAccount(reading),
    kind: "loan",
    firstDay: reading.date,
    lastDay: reading.date,
    opening: null,
    closing: fromCents(-printedCents(reading.debt)),
    terms: {
      interest: checked.interest,
      interestFrom: reading.interest_from,
      interestTo: reading.interest_to,
      rate: reading.rate,
      rateKind: reading.rate_kind,
      margin: reading.margin,
      fixedUntil: reading.fixed_until,
      repayment: reading.repayment,
      fees: reading.fees,
      amountDue: reading.amount_due,
      dueDay: reading.due_day,
    },
    borrowers: checked.borrowers.map(({ name, share }) => ({ name: shortenNumbers(name), share })),
    printed: loanToBePrinted(reading),
    isProven: checked.isProven,
  };
}

/** The same for several loans in one document, which must print the totals, too. */
export function prepareLoans(
  { total_debt, total_amount_due }: LoansReading,
  loans: { reading: LoanReading; checked: CheckedLoan }[],
): PreparedLoan[] {
  return loans.map(({ reading, checked }) => {
    const loan = prepareLoan(reading, checked);
    return {
      ...loan,
      printed: { ...loan.printed, figures: [...loan.printed.figures, total_debt, total_amount_due] },
    };
  });
}

const ORDER = "order";
/** Whether the number of an order is printed. */
export const printsReference = (mark: PreparedTrades["references"][number], text: string) =>
  isPrinted(mark, ORDER, text);

/** The same for what happened in a depot. `currencies`: those the family's depots have. */
export function prepareTrades(reading: TradesReading, checked: CheckedTrade[], currencies: string[]): PreparedTrades {
  const { file, bank, account_numbers, account_last_digits, title, date } = reading;
  const references = reading.trades.map(({ reference }) => (reference === null ? null : markOf(reference, ORDER)));
  return {
    kind: "trades",
    ...{ file, bank },
    numbers: account_numbers.flatMap((number) =>
      currencies.map((currency) => ({ mark: markOf(number, currency), currency })),
    ),
    lastDigits: account_last_digits,
    document: {
      ...{ kind: documentKindOf(reading.trades), title, sender: bank, isBank: true, day: date },
      lastDigits: account_last_digits ?? plainNumber(account_numbers[0] ?? "").slice(-4),
    },
    trades: reading.trades.map((trade, i) => ({
      ...{ kind: trade.kind, day: trade.date, name: shortenNumbers(trade.name), isin: trade.isin },
      ...{ units: trade.units, price: trade.price, currency: trade.currency },
      isPriceInPercent: trade.price_in_percent,
      amount: trade.amount,
      amountCurrency: trade.amount_currency,
      fees: checked[i]?.fees ?? "0.00",
      swissTax: checked[i]?.swissTax ?? "0.00",
      otherTax: checked[i]?.otherTax ?? "0.00",
      reference: references[i]?.fingerprint ?? null,
    })),
    printed: tradesToBePrinted(reading),
    references: references.filter((reference) => reference !== null),
    isProven: checked.every((trade) => trade.isProven),
    isConverted: checked.some((trade) => trade.isConverted),
  };
}

/** Deletes the readings whose document never came. */
export const dropExpired = () =>
  withDb(async (db) => {
    await db.delete(uploads).where(lt(uploads.expiresAt, new Date()));
  });

/**
 * Keeps a reading, one statement per account, until its document arrives. Returns the ticket: permission for one upload,
 * for a few minutes. Without a statement, the document is only to be opened.
 */
export const expectUpload = (statement: (PreparedStatement | PreparedTrades)[], dryRunId: string | null) =>
  saveTicket(statement, dryRunId, MINUTES);

/** A ticket for several uploads, each with its reading, so that nothing waits here. */
export const expectSeveral = (dryRunId: string | null) => saveTicket("several", dryRunId, MINUTES_FOR_SEVERAL);

async function saveTicket(
  statement: (typeof uploads.$inferInsert)["statement"],
  dryRunId: string | null,
  minutes: number,
): Promise<string> {
  const ticket = newToken();
  await dropExpired();
  const expiresAt = new Date(Date.now() + minutes * 60_000);
  await withDb((db) => db.insert(uploads).values({ ticketHash: hashOf(ticket), dryRunId, statement, expiresAt }));
  return ticket;
}

const SEVERAL = sql`${uploads.statement} = '"several"'`;

/** What a ticket for one document was given for; null if it is made up, used or expired, or if its dry run has ended. */
const take = (
  ticket: string,
  isToOpen: boolean,
): Promise<{ statements: (PreparedStatement | PreparedTrades)[]; dryRunId: string | null } | null> =>
  withDb(async (db) => {
    const [upload] = await db
      .delete(uploads)
      .where(
        and(
          eq(uploads.ticketHash, hashOf(ticket)),
          gt(uploads.expiresAt, new Date()),
          not(SEVERAL),
          sql`(${uploads.statement} = '[]') = ${isToOpen}`,
        ),
      )
      .returning({ statements: uploads.statement, dryRunId: uploads.dryRunId });
    // One handed out before a deployment that brought several statements has a single one.
    return upload && upload.statements !== "several" ? { ...upload, statements: [upload.statements].flat() } : null;
  });

/** Which import or dry run a ticket for several is from. It stays valid until it expires. */
export const findTicketForSeveral = (ticket: string): Promise<{ dryRunId: string | null } | null> =>
  withDb(async (db) => {
    const [found] = await db
      .select({ dryRunId: uploads.dryRunId })
      .from(uploads)
      .where(and(eq(uploads.ticketHash, hashOf(ticket)), gt(uploads.expiresAt, new Date()), SEVERAL));
    return found ?? null;
  });

/** With the reading that the document is compared with. */
export const takeUpload = (ticket: string) => take(ticket, false);

/** For a protected document that is only to be opened. */
export const takeOpening = (ticket: string) => take(ticket, true);
