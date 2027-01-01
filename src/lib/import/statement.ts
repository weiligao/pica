import { z } from "zod";
import { CATEGORIES } from "@/lib/categories";
import { AMOUNT_FORMAT, toCents, type Cents } from "./amounts";
import { OTHER_KINDS } from "./document";
import { addDays } from "./periods";

const amount = z.string().regex(AMOUNT_FORMAT, 'Must look like "1234.50" or "-1234.50"');
const date = z.iso.date();
/** Becomes part of a folder's or file's name. */
const nameFormat = /^[\p{L}\p{N}][\p{L}\p{N} &-]{0,39}$/u;
const fullNumber = z
  .string()
  .regex(/^(?!.*[xX*]{2})[A-Za-z0-9][A-Za-z0-9 ./-]{5,44}$/, "Only complete numbers, as printed")
  .describe("Complete, as printed.");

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
    .regex(nameFormat, "Only letters, digits, spaces, & and -")
    .describe("The bank's short name, without its legal form."),
  account_numbers: z
    .array(fullNumber)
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
        payee: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .nullable()
          .describe(
            "Who got the money or sent it, as written in the text, without address, branch, legal form or numbers, so that it is the same on every statement. With a payment service, the shop or person behind it. Null if the text names nobody.",
          ),
        category: z
          .enum(CATEGORIES)
          .nullable()
          .describe(
            "Your suggestion what it was for; a person can correct it. Null if you can't tell. A refund has the category of the purchase. card_settlement: paying a card's bill. own_transfer: between accounts of one person. family_transfer: between people of the family. loan_payment: repayment, with or without interest. property_upkeep: repairs, renovation and condominium fees. authorities: fees of public offices.",
          ),
      }),
    )
    .max(1000)
    .describe(
      'Every payment in the order printed. Amounts exactly as printed, as "1234.50"; money going out is negative.',
    ),
});
export type StatementReading = z.infer<typeof statementReading>;

/** What Claude read in any other document: enough to file it. */
export const otherReading = z.object({
  file: fileRef,
  kind: z
    .enum(OTHER_KINDS)
    .describe(
      "terms: terms and conditions. fees: a list of fees. cost_information: costs of an investment, before or after. letter: anything else from a known sender.",
    ),
  title: z
    .string()
    .regex(nameFormat, "Only letters, digits, spaces, & and -")
    .describe(
      'What it is, short and in German, such as "AGB" or "Kosteninformation". No names, amounts or account numbers.',
    ),
  sender: z
    .string()
    .regex(nameFormat, "Only letters, digits, spaces, & and -")
    .describe("The short name of the company that sent it, without its legal form."),
  is_bank: z.boolean().describe("Whether the sender is a bank or a broker."),
  date: date.describe("The date printed on it. For a tax certificate, the last day of the year it is for."),
  account_number: fullNumber
    .nullable()
    .describe("If it is about one account whose number is printed in full. Otherwise null."),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable()
    .describe("The currency of that account. Otherwise null."),
});
export type OtherReading = z.infer<typeof otherReading>;

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, " ");

const abs = (cents: Cents) => (cents < BigInt(0) ? -cents : cents);

/**
 * What is wrong with a reading by itself. The texts go back to Claude and name only what it sent, so that they can't
 * tell anything it doesn't know.
 */
export function readingProblems(
  {
    account_numbers,
    account_last_digits,
    period_start,
    period_end,
    opening_balance,
    closing_balance,
    payments,
  }: StatementReading,
  today: string,
): string[] {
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
  // A day more, because it can be tomorrow already where the bank is.
  if (period_end > addDays(today, 1)) {
    problems.push("The period ends in the future.");
  }
  if (payments.some(({ date }) => date < period_start || date > period_end)) {
    problems.push("A payment is outside the period.");
  }
  if (payments.some(({ payee, text }) => payee !== null && !plain(text).includes(plain(payee)))) {
    problems.push("A payee isn't part of its payment's text.");
  }
  const sum = payments.reduce((total, { amount }) => total + toCents(amount), toCents(opening_balance));
  if (sum !== toCents(closing_balance)) {
    problems.push("The opening balance and the payments don't add up to the closing balance.");
  }
  return problems;
}

/**
 * Every amount the document must contain, without its sign, and how often at least: as often as there are payments of
 * it. A balance of zero isn't always printed.
 */
export function amountsToFind({
  opening,
  closing,
  payments,
}: {
  opening: string;
  closing: string;
  payments: { amount: string }[];
}): Map<Cents, number> {
  const times = new Map<Cents, number>();
  for (const { amount } of payments) {
    const cents = abs(toCents(amount));
    times.set(cents, (times.get(cents) ?? 0) + 1);
  }
  for (const balance of [opening, closing]) {
    const cents = abs(toCents(balance));
    times.set(cents, times.get(cents) ?? 1);
  }
  times.delete(BigInt(0));
  return times;
}
