import { z } from "zod";
import { CATEGORIES } from "@/lib/categories";
import { AMOUNT_FORMAT, fromCents, toCents, type Cents } from "./amounts";
import { OTHER_KINDS } from "./document";
import { expectedPensions, pensionProblems } from "./pensions";
import { plainNumber } from "./numbers";
import { addDays } from "./periods";

const amount = z.string().regex(AMOUNT_FORMAT, 'Must look like "1234.50" or "-1234.50"');
export const date = z.iso.date();
/** Rates, and so Pica, only know the official code for renminbi. */
export const currency = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .overwrite((code) => (code === "RMB" ? "CNY" : code));
export const AS_CODE =
  'Its ISO code, also if a sign or a word is printed. CNY for renminbi, printed as "RMB", "人民币", "元" or, by a Chinese bank, "¥".';
/** Becomes part of a folder's or file's name. */
const nameFormat = /^[\p{L}\p{N}][\p{L}\p{N} &-]{0,39}$/u;
export const fullNumber = z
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

/** What every statement says about its account, whatever else is in it. */
export const accountFields = {
  file: fileRef,
  bank: z
    .string()
    .regex(nameFormat, "Only letters, digits, spaces, & and -")
    .describe("The short name of the bank, pension fund or insurance, without its legal form."),
  account_numbers: z
    .array(fullNumber)
    .max(5)
    .describe(
      "Every number of this account that is printed in full, such as its IBAN and an older number, the one the statement is for first. Not those of other accounts, such as where interest is paid to. For a pension fund or an insurance, the contract, policy or member number. Never an AHV or social security number, which is the person's. Empty if only the last digits are printed.",
    ),
  account_last_digits: z
    .string()
    .regex(/^\d{4}$/)
    .nullable()
    .describe("The last four digits, only if no number is printed in full, as for most cards. Otherwise null."),
  currency: currency.describe(AS_CODE),
  holder_name: z.string().max(100).nullable().describe("Whose account it is, as printed."),
  expected_pensions: expectedPensions,
};

/** What Claude read in an account statement. */
export const statementReading = z.object({
  ...accountFields,
  account_type: z
    .enum([
      "everyday",
      "savings",
      "time_deposit",
      "card",
      "pension",
      "pension_fund",
      "life_insurance",
      "mortgage",
      "loan",
      "other",
    ])
    .describe(
      "What kind of account it is; other if you can't tell. pension: money for retirement in one's own contract, such as a Säule 3a or a Riester contract. pension_fund: from work.",
    ),
  period_start: date
    .nullable()
    .describe(
      "The first day it is for. If only the day of the opening balance is printed, that day. Null if neither is printed: never work it out.",
    ),
  period_end: date.describe(
    "The last day it is for, or else the day of the closing balance, or else the day it was made.",
  ),
  opening_balance: amount
    .nullable()
    .describe(
      "Negative if the account is overdrawn, or for money owed on a card or a loan. Null if none is printed: never work it out.",
    ),
  total_before_rounding: amount
    .nullable()
    .describe(
      "Only if a card's bill in CHF prints its exact total and, as the closing balance, the same rounded to 5 centimes: the exact one, with the sign of the balance. Otherwise null, also if the rounding is printed as a line of its own: that is a payment.",
    ),
  card_totals: z
    .object({
      totals: z.array(amount).min(1).max(20).describe("The printed total of each card, with the sign of the balance."),
      left_out: z
        .array(amount)
        .max(100)
        .describe(
          "The amount of each payment that none of them includes, such as money paid to the card, as in payments.",
        ),
    })
    .nullish()
    .describe(
      "Only if a card's bill in CHF has a closing balance rounded to 5 centimes and prints an exact total of what each card was used for, but not the exact closing balance. Otherwise null.",
    ),
  closing_balance: amount,
  time_deposit: z
    .object({
      rate: z
        .string()
        .regex(/^\d{1,2}(\.\d{1,6})?$/, 'Must look like "1.25" or "2"')
        .nullable()
        .describe(
          "The yearly interest rate in percent, without the sign for percent, as printed. Null if not printed.",
        ),
      last_day: date
        .nullable()
        .describe("The day the money is free again or the deposit is renewed. Null if not printed: never work it out."),
    })
    .nullish()
    .describe(
      "Only for a time deposit: its terms from the last day of the statement on. If it was renewed by then, those of the renewed one. Otherwise null.",
    ),
  payments: z
    .array(
      z.object({
        date,
        amount,
        text: z
          .string()
          .max(500)
          .describe(
            "What the bank printed for it, on one line, with every number as printed, such as IBANs and references.",
          ),
        payee: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .nullable()
          .describe(
            "Who got the money or sent it: a part of the text, copied letter by letter and never tidied up, without address, branch, legal form or numbers, so that it is the same on every statement. With a payment service, the shop or person behind it. Null if the text names nobody.",
          ),
        category: z
          .enum(CATEGORIES)
          .nullable()
          .describe(
            "Your suggestion what it was for; a person can correct it. Null if you can't tell. A refund has the category of the purchase, as has what friends pay back for a meal or something bought for them. subscriptions: apps, online storage, streaming, newspapers, and fees of sports and other clubs; not phone or internet. income: salary and other income that fits none of the next three. pension_income: pensions paid out, from a state, an employer or an insurance. investment_income: interest and dividends received. rental_income: rent received for a property of the family, from tenants or a property manager; never rent paid. rent_deposit: a deposit for rented rooms, received, paid or given back; moving it to or from an account of its own is own_transfer. taxes: not property tax. card_settlement: paying a card's bill. own_transfer: between accounts of one person. family_transfer: between people of the family. loan_payment: repayment, with or without interest. property_upkeep: repairs, renovation, condominium fees and property tax. donations: gifts to charities and other non-profit organizations, not membership fees. authorities: fees of public offices.",
          ),
      }),
    )
    .max(1000)
    .describe(
      'Every payment in the order printed. Amounts exactly as printed, as "1234.50"; money going out is negative.',
    ),
});
export type StatementReading = z.infer<typeof statementReading>;

/** What Claude read in one document with statements of several accounts. */
export const accountsReading = z.object({
  file: fileRef,
  bank: accountFields.bank,
  accounts: z
    .array(
      statementReading.omit({ file: true, bank: true }).extend({
        part_name: z
          .string()
          .trim()
          .min(1)
          .max(60)
          .nullable()
          .describe(
            'Only for a part of an account that has balances and payments of its own but no number of its own, such as a savings pot or "Space": its name as printed next to its balances, with the number of the account it belongs to in account_numbers. If the document has balances only for all pots together, they are one part with the name of that line, such as "Spaces". Otherwise null.',
          ),
      }),
    )
    .min(2)
    .max(20)
    .describe(
      "Every account in the document, also one without payments, each with only its own balances and payments. Money moved between two of them is a payment in both. What a part got or paid and the document only shows in a sum, such as interest, is a payment on the last day of the period. Never a total of several accounts with balances of their own.",
    ),
});
export type AccountsReading = z.infer<typeof accountsReading>;
export type AccountReading = StatementReading & { part_name?: string | null };

/** What Claude read in any other document: enough to file it. */
export const otherReading = z.object({
  file: fileRef,
  kind: z
    .enum(OTHER_KINDS)
    .describe(
      "terms: terms and conditions. fees: a list of fees. cost_information: costs of an investment, before or after. trade: a purchase or sale of shares, funds or other securities that submit_trades can't take, such as a cancellation. dividend: the same for a payout of a share or fund, or the interest of a bond. property: about a home, building or land of the family or its tenancies, such as a purchase contract, a land register extract, a valuation or a yearly settlement. rental_contract: for a home, parking space or other rooms, rented out or rented, with its later changes. insurance_policy: what an insurance covers and costs, also a change to it, but not a bill for its premium. contract: any other, also for a mortgage. tax_certificate: what anyone but a tax office confirms for the tax return, such as about dividends, a property, a year's salary, pensions received or a donation. tax_assessment: an assessment, a bill or a demand for prepayments from a tax office, also for property tax. invoice: also one for a property, from a doctor or for an insurance premium. reimbursement: what an insurance pays back or not, such as a health insurance for medical costs. letter: anything else from a known sender. state_pension: what a state pension may pay or is based on, such as from the AHV or the Deutsche Rentenversicherung.",
    ),
  title: z
    .string()
    .regex(nameFormat, "Only letters, digits, spaces, & and -")
    .describe(
      'What it is, short and in English, such as "Terms and conditions" or "Cost information". For a trade "Purchase" or "Sale". No names, amounts, account numbers or anything about somebody\'s health.',
    ),
  sender: z
    .string()
    .regex(nameFormat, "Only letters, digits, spaces, & and -")
    .describe(
      "The short name of the company that sent it, without its legal form. For a property or rental contract without a company, the name of the other person, such as the tenant or the seller.",
    ),
  is_bank: z.boolean().describe("Whether the sender is a bank or a broker."),
  date: date.describe(
    "The date printed on it. For a tax certificate or assessment, the last day of the year it is for.",
  ),
  account_number: fullNumber
    .nullable()
    .describe(
      "If it is about one account whose number is printed in full. For a trade or dividend, the depot's, not that of the account the money goes to or comes from. Otherwise null.",
    ),
  currency: currency
    .nullable()
    .describe(
      "The currency of that account, which for a trade or dividend can be another than that of the amount. Otherwise null.",
    ),
});
export type OtherReading = z.infer<typeof otherReading>;

/** What a statement doesn't print, worked out from the rest. */
export interface Completed {
  firstDay: string;
  opening: string;
  isStartPrinted: boolean;
  isOpeningPrinted: boolean;
}

/**
 * Without an opening balance, it is what the payments leave of the closing one. Without a first day, a statement that
 * ends with a month is for that month, and any other only for the days it shows something of.
 */
export function complete({
  period_start,
  period_end,
  opening_balance,
  total_before_rounding,
  closing_balance,
  payments,
}: StatementReading): Completed {
  const sum = payments.reduce((total, { amount }) => total + toCents(amount), BigInt(0));
  const month = addDays(period_end, 1).endsWith("-01") ? [`${period_end.slice(0, 7)}-01`] : [];
  const [first = period_end] = [...month, ...payments.map(({ date }) => date), period_end].sort();
  return {
    firstDay: period_start ?? first,
    opening: opening_balance ?? fromCents(toCents(total_before_rounding ?? closing_balance) - sum),
    isStartPrinted: period_start !== null,
    isOpeningPrinted: opening_balance !== null,
  };
}

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, " ");

/** Whether a bill's total is its exact one rounded to the nearest 5 centimes, the only difference Pica accepts. */
function isRounded({
  account_type,
  currency,
  total_before_rounding,
  closing_balance,
}: Pick<StatementReading, "account_type" | "currency" | "total_before_rounding" | "closing_balance">): boolean {
  const closing = toCents(closing_balance);
  const difference = abs(closing - toCents(total_before_rounding ?? closing_balance));
  return (
    account_type === "card" &&
    currency === "CHF" &&
    closing % BigInt(5) === BigInt(0) &&
    difference > BigInt(0) &&
    difference <= BigInt(2)
  );
}

/** The rounding as a payment, so that the stored payments give the closing balance. Always in English. */
export const roundingPayments = ({
  lastDay,
  beforeRounding,
  closing,
}: {
  lastDay: string;
  beforeRounding: string | null;
  closing: string;
}) =>
  beforeRounding
    ? [
        {
          day: lastDay,
          amount: fromCents(toCents(closing) - toCents(beforeRounding)),
          text: "Rounded to 5 Rappen",
          payee: null,
          category: null,
        },
      ]
    : [];

const sumOf = (amounts: string[]) => amounts.reduce((total, amount) => total + toCents(amount), BigInt(0));

/** The exact closing balance, if the document prints it, or if its cards' totals prove it. */
export function exactClosing(reading: StatementReading): string {
  const { total_before_rounding, card_totals, closing_balance, payments } = reading;
  return (
    total_before_rounding ??
    (card_totals
      ? fromCents(sumOf([complete(reading).opening, ...payments.map(({ amount }) => amount)]))
      : closing_balance)
  );
}

/** Whether the cards' totals and the payments to the card are all payments of a bill. */
function areTotalsRight(
  { totals, left_out }: NonNullable<StatementReading["card_totals"]>,
  amounts: string[],
): boolean {
  const rest = [...amounts];
  const areListed = left_out.every((amount) => {
    const at = rest.indexOf(amount);
    return at !== -1 && rest.splice(at, 1).length > 0;
  });
  return areListed && sumOf(rest) === sumOf(totals);
}

const abs = (cents: Cents) => (cents < BigInt(0) ? -cents : cents);

/** An AHV number, or a German social security number. */
const PERSONS_NUMBER = /^(756\d{10}|\d{8}[A-Z]\d{3})$/;

/** What is wrong with what every reading says about its account. */
export function accountProblems(
  {
    account_numbers,
    account_last_digits,
    holder_name,
    expected_pensions,
  }: Pick<StatementReading, "account_numbers" | "account_last_digits" | "holder_name" | "expected_pensions">,
  { canBeByName = false } = {},
): string[] {
  const problems = pensionProblems(expected_pensions ?? []);
  const isByName = canBeByName && account_numbers.length === 0 && account_last_digits === null;
  if (isByName && !holder_name?.trim()) {
    problems.push("Without any number, give the holder's name as printed.");
  }
  if (!isByName && (account_numbers.length === 0) === (account_last_digits === null)) {
    problems.push("Give either the complete account numbers, or the last four digits if none is complete.");
  }
  if (account_numbers.some((number) => PERSONS_NUMBER.test(plainNumber(number)))) {
    problems.push("An AHV or social security number is the person's, not the account's: leave it out.");
  }
  if (account_numbers.some((number) => number.replace(/\D/g, "").length < 6)) {
    problems.push("An account number is too short to be complete.");
  }
  return problems;
}

/** The numbers of the payments something is true of, counted from 1, so that Claude needn't search for them. */
const whichOf = (payments: StatementReading["payments"], isSo: (payment: (typeof payments)[number]) => boolean) =>
  payments.flatMap((payment, i) => (isSo(payment) ? [i + 1] : [])).join(", ");

/**
 * What is wrong with a reading by itself. The texts go back to Claude and name only what it sent, so that they can't
 * tell anything it doesn't know.
 */
export function readingProblems(reading: StatementReading, today: string): string[] {
  const { period_end, payments, opening_balance, total_before_rounding, card_totals, closing_balance } = reading;
  const { firstDay, opening } = complete(reading);
  const problems = accountProblems(reading);
  if (firstDay > period_end) {
    problems.push("The period ends before it starts.");
  }
  // A day more, because it can be tomorrow already where the bank is.
  if (period_end > addDays(today, 1)) {
    problems.push("The period ends in the future.");
  }
  const outside = whichOf(payments, ({ date }) => date < firstDay || date > period_end);
  if (outside) {
    problems.push(`A payment is outside the period: number ${outside}.`);
  }
  const changed = whichOf(payments, ({ payee, text }) => payee !== null && !plain(text).includes(plain(payee)));
  if (changed) {
    problems.push(`A payee isn't part of its payment's text, letter by letter: number ${changed}.`);
  }
  const amounts = payments.map(({ amount }) => amount);
  const sum = sumOf([opening, ...amounts]);
  if (total_before_rounding !== null && !isRounded(reading)) {
    problems.push(
      "Give a total before rounding only for a card's bill in CHF whose closing balance is that total rounded to the nearest 5 centimes.",
    );
  }
  if (reading.time_deposit && reading.account_type !== "time_deposit") {
    problems.push("Only a time deposit has the terms of one.");
  }
  if (card_totals) {
    const exact = exactClosing(reading);
    if (total_before_rounding !== null) {
      problems.push("Give either the total before rounding or the totals of the cards.");
    } else if (opening_balance === null) {
      problems.push("Give the totals of the cards only for a bill that prints the opening balance.");
    } else if (!areTotalsRight(card_totals, amounts)) {
      problems.push("The payments without those left out don't add up to the totals of the cards.");
    } else if (exact !== closing_balance && !isRounded({ ...reading, total_before_rounding: exact })) {
      problems.push(
        "The opening balance and the payments don't add up to the closing balance, also if they are rounded to the nearest 5 centimes.",
      );
    }
  } else if (sum !== toCents(total_before_rounding ?? closing_balance)) {
    problems.push(
      `The opening balance and the payments don't add up to the ${total_before_rounding === null ? "closing balance" : "total before rounding"}.`,
    );
  }
  return problems;
}

type OneAccount = AccountsReading["accounts"][number];

/** Whether two accounts could be taken for the same. One number can have an account per currency, and parts. */
function lookAlike(a: OneAccount, b: OneAccount): boolean {
  const partOf = ({ part_name }: OneAccount) => plain(part_name ?? "");
  if (a.currency !== b.currency || partOf(a) !== partOf(b)) {
    return false;
  }
  const numbers = a.account_numbers.map(plainNumber);
  if (b.account_numbers.some((number) => numbers.includes(plainNumber(number)))) {
    return true;
  }
  const endOf = ({ account_last_digits, account_numbers }: OneAccount) =>
    account_last_digits ?? plainNumber(account_numbers[0] ?? "").slice(-4);
  return (a.account_last_digits ?? b.account_last_digits) !== null && endOf(a) === endOf(b);
}

/** What is wrong with a reading of several accounts: each by itself, and whether they can be told apart. */
export function accountsProblems({ file, bank, accounts }: AccountsReading, today: string): string[] {
  const problems = accounts.flatMap((account, i) => [
    ...readingProblems({ ...account, file, bank }, today).map((problem) => `Account ${i + 1}: ${problem}`),
    ...(account.part_name !== null && account.account_numbers.length === 0
      ? [`Account ${i + 1}: A part needs the complete number of the account it belongs to.`]
      : []),
  ]);
  if (accounts.some((account, i) => accounts.slice(i + 1).some((other) => lookAlike(account, other)))) {
    problems.push(
      "Two accounts have the same number and currency. Leave out a number they share, or give the name of the part that has none of its own. If the document names neither, call set_aside with several_accounts.",
    );
  }
  return problems;
}

interface Moved {
  isPart?: boolean;
  payments: { day: string; amount: string }[];
}

/**
 * The accounts of a document without what a part, such as a savings pot, got from or paid to another of them: the line
 * of that other account can be the only one that says so.
 */
export function withoutTransfersOfParts<T extends Moved>(accounts: T[]): T[] {
  const left = accounts.map((account) => ({ ...account, payments: [...account.payments] }));
  for (const part of left.filter(({ isPart }) => isPart)) {
    // Each payment of another account stands for one of the part.
    const ofOthers = left.flatMap((other) => (other === part ? [] : other.payments));
    part.payments = part.payments.filter(({ day, amount }) => {
      const at = ofOthers.findIndex((other) => other.day === day && toCents(other.amount) === -toCents(amount));
      return at === -1 || ofOthers.splice(at, 1).length === 0;
    });
  }
  return left;
}

interface ToFind {
  opening: string;
  /** Left out in readings from before it could be missing. */
  isOpeningPrinted?: boolean;
  beforeRounding: string | null;
  /** Printed instead of the total before rounding. */
  cardTotals?: string[];
  closing: string;
  payments: { amount: string }[];
}

/**
 * Every amount the document must contain, without its sign, and how often at least: as often as there are payments of
 * it. A rounded total and the exact one, or those of the cards, must be there besides the payments and the opening balance, as they are all that
 * explains the difference. A balance of zero isn't always printed. Of several accounts, all payments count together.
 */
export function amountsToFind(...accounts: ToFind[]): Map<Cents, number> {
  const times = new Map<Cents, number>();
  const addOne = (amount: string) => {
    const cents = abs(toCents(amount));
    times.set(cents, (times.get(cents) ?? 0) + 1);
  };
  accounts.forEach(({ payments }) => payments.forEach(({ amount }) => addOne(amount)));
  const balances = accounts.flatMap(({ opening, isOpeningPrinted = true, beforeRounding, closing }) => [
    ...(isOpeningPrinted ? [opening] : []),
    ...(beforeRounding ? [] : [closing]),
  ]);
  for (const balance of balances) {
    const cents = abs(toCents(balance));
    times.set(cents, times.get(cents) ?? 1);
  }
  for (const { beforeRounding, cardTotals, closing } of accounts) {
    if (beforeRounding) {
      [...(cardTotals ?? [beforeRounding]), closing].forEach(addOne);
    }
  }
  times.delete(BigInt(0));
  return times;
}
