import "server-only";
import { and, eq, gt, lt } from "drizzle-orm";
import { plainNumber, shortenNumbers } from "@/lib/import/numbers";
import type { StatementReading } from "@/lib/import/statement";
import { hashOf, newToken } from "@/server/auth/secrets";
import { withDb } from "@/server/db/client";
import { uploads, type PreparedStatement } from "@/server/db/schema";
import { markOf } from "./account-number";

const MINUTES = 10;

/** A checked reading as it is stored: without a full account number, also in the payments' texts. */
export function prepare(reading: StatementReading): PreparedStatement {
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
