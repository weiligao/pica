import "server-only";
import { and, eq, gt, lt } from "drizzle-orm";
import { plainNumber, shortenNumbers } from "@/lib/import/numbers";
import { toBePrinted, type CheckedHoldings, type HoldingsReading } from "@/lib/import/holdings";
import type { StatementReading } from "@/lib/import/statement";
import { hashOf, newToken } from "@/server/auth/secrets";
import { withDb } from "@/server/db/client";
import { uploads, type PreparedHoldings, type PreparedStatement } from "@/server/db/schema";
import { markOf } from "./account-number";

const MINUTES = 10;

function prepareAccount(reading: StatementReading | HoldingsReading) {
  const { currency, account_numbers, account_last_digits } = reading;
  return {
    file: reading.file,
    bank: reading.bank,
    numbers: account_numbers.map((number) => markOf(number, currency)),
    lastDigits:
      account_last_digits ??
      plainNumber(account_numbers[0] ?? "")
        .replace(/\D/g, "")
        .slice(-8),
    type: reading.account_type,
    currency,
    printedName: reading.holder_name && shortenNumbers(reading.holder_name),
  };
}

/** A checked reading as it is stored: without a full account number, also in the payments' texts. */
export function prepare(reading: StatementReading): PreparedStatement {
  return {
    ...prepareAccount(reading),
    kind: "movements",
    firstDay: reading.period_start,
    lastDay: reading.period_end,
    opening: reading.opening_balance,
    beforeRounding: reading.total_before_rounding,
    closing: reading.closing_balance,
    payments: reading.payments.map(({ date, amount, text, payee, category }) => ({
      day: date,
      amount,
      text: shortenNumbers(text),
      payee: payee && shortenNumbers(payee),
      category,
    })),
  };
}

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

/** Deletes the readings whose document never came. */
export const dropExpired = () =>
  withDb(async (db) => {
    await db.delete(uploads).where(lt(uploads.expiresAt, new Date()));
  });

/** Keeps a reading until its document arrives. Returns the ticket: permission for one upload, for a few minutes. */
export async function expectUpload(statement: PreparedStatement): Promise<string> {
  const ticket = newToken();
  await dropExpired();
  const expiresAt = new Date(Date.now() + MINUTES * 60_000);
  await withDb((db) => db.insert(uploads).values({ ticketHash: hashOf(ticket), statement, expiresAt }));
  return ticket;
}

/** The reading a ticket was given for; null if it is made up, used or expired. */
export const takeUpload = (ticket: string): Promise<PreparedStatement | null> =>
  withDb(async (db) => {
    const [upload] = await db
      .delete(uploads)
      .where(and(eq(uploads.ticketHash, hashOf(ticket)), gt(uploads.expiresAt, new Date())))
      .returning({ statement: uploads.statement });
    return upload?.statement ?? null;
  });
