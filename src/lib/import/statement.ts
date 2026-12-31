import { z } from "zod";
import { AMOUNT_FORMAT, toCents, type Cents } from "./amounts";

const amount = z.string().regex(AMOUNT_FORMAT, 'Must look like "1234.50" or "-1234.50"');
const date = z.iso.date();

/** What Claude read in an account statement. */
export const statementReading = z.object({
  bank: z
    .string()
    .regex(/^[\p{L}\p{N}][\p{L}\p{N} &-]{0,39}$/u, "Only letters, digits, spaces, & and -")
    .describe("The bank's short name, without its legal form."),
  account_last_digits: z
    .string()
    .regex(/^\d{4}$/)
    .describe("Only the last four digits of the account number."),
  currency: z.string().regex(/^[A-Z]{3}$/),
  period_start: date,
  period_end: date,
  opening_balance: amount,
  closing_balance: amount,
  payments: z
    .array(z.object({ date, amount }))
    .max(1000)
    .describe(
      'Every payment in the order printed. Amounts exactly as printed, as "1234.50"; money going out is negative.',
    ),
});
export type StatementReading = z.infer<typeof statementReading>;

const abs = (cents: Cents) => (cents < BigInt(0) ? -cents : cents);

/**
 * What is wrong with a reading by itself. The texts go back to Claude and name only what it sent, so that they can't
 * tell anything it doesn't know.
 */
export function readingProblems({
  period_start,
  period_end,
  opening_balance,
  closing_balance,
  payments,
}: StatementReading): string[] {
  const problems = [];
  if (period_start > period_end) {
    problems.push("The period ends before it starts.");
  }
  if (payments.some(({ date }) => date < period_start || date > period_end)) {
    problems.push("A payment is outside the period.");
  }
  const sum = payments.reduce((total, { amount }) => total + toCents(amount), toCents(opening_balance));
  if (sum !== toCents(closing_balance)) {
    problems.push("The opening balance and the payments don't add up to the closing balance.");
  }
  return problems;
}

/** Every amount the document must contain, without its sign. A balance of zero isn't always printed. */
export function amountsToFind({ opening_balance, closing_balance, payments }: StatementReading): Cents[] {
  const all = [opening_balance, closing_balance, ...payments.map(({ amount }) => amount)].map((a) => abs(toCents(a)));
  return [...new Set(all)].filter((cents) => cents !== BigInt(0));
}

/** Where the file goes in the family's storage, relative to its folder for finances. */
export interface Filing {
  name: string;
  folder: string;
}

export const PENDING_FOLDER = "Inbox/Pending";

export function filingOf({ bank, account_last_digits, currency, period_end }: StatementReading): Filing {
  return { name: `${period_end} ${bank} ${account_last_digits} ${currency}.pdf`, folder: `Statements/${bank}` };
}
