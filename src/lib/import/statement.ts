import { z } from "zod";
import { AMOUNT_FORMAT, toCents, type Cents } from "./amounts";

const amount = z.string().regex(AMOUNT_FORMAT, 'Must look like "1234.50" or "-1234.50"');
const date = z.iso.date();

/** A file in the family's storage. */
export const fileRef = z.object({
  id: z
    .string()
    .regex(/^\S{1,500}$/)
    .describe('The file\'s address in OneDrive, such as "file:///…/…", exactly as the connector gives it.'),
  name: z.string().min(1).max(255).describe("Its current name, with the extension."),
});
export type FileRef = z.infer<typeof fileRef>;

/** What Claude read in an account statement. */
export const statementReading = z.object({
  file: fileRef,
  bank: z
    .string()
    .regex(/^[\p{L}\p{N}][\p{L}\p{N} &-]{0,39}$/u, "Only letters, digits, spaces, & and -")
    .describe("The bank's short name, without its legal form."),
  account_numbers: z
    .array(
      z
        .string()
        .regex(/^(?!.*[xX*]{2})[A-Za-z0-9][A-Za-z0-9 ./-]{5,44}$/, "Only complete numbers, as printed")
        .describe("Complete, as printed."),
    )
    .max(5)
    .describe(
      "Every number of this account that is printed in full, such as its IBAN and an older number. Not those of other accounts. Empty if only the last digits are printed.",
    ),
  account_last_digits: z
    .string()
    .regex(/^\d{4}$/)
    .nullable()
    .describe("The last four digits, only if no number is printed in full, as for most cards. Otherwise null."),
  account_type: z
    .enum(["everyday", "savings", "time_deposit", "card", "pension", "other"])
    .describe("What kind of account it is; other if you can't tell."),
  currency: z.string().regex(/^[A-Z]{3}$/),
  holder_name: z.string().max(100).nullable().describe("Whose account it is, as printed."),
  period_start: date,
  period_end: date,
  opening_balance: amount.describe("Negative if the account is overdrawn, or for money owed on a card."),
  closing_balance: amount,
  payments: z
    .array(
      z.object({
        date,
        amount,
        text: z.string().max(500).describe("What the bank printed for it, on one line."),
      }),
    )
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
  account_numbers,
  account_last_digits,
  period_start,
  period_end,
  opening_balance,
  closing_balance,
  payments,
}: StatementReading): string[] {
  const problems = [];
  if ((account_numbers.length === 0) === (account_last_digits === null)) {
    problems.push("Give either the complete account numbers, or the last four digits if none is complete.");
  }
  if (account_numbers.some((number) => number.replace(/\D/g, "").length < 6)) {
    problems.push("An account number is too short to be complete.");
  }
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
export function amountsToFind({
  opening,
  closing,
  payments,
}: {
  opening: string;
  closing: string;
  payments: { amount: string }[];
}): Cents[] {
  const all = [opening, closing, ...payments.map(({ amount }) => amount)].map((a) => abs(toCents(a)));
  return [...new Set(all)].filter((cents) => cents !== BigInt(0));
}
