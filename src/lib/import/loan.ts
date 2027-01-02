import { z } from "zod";
import { leadsTo, type Debt, type Extra, type Plan } from "@/lib/amortization";
import { RATE_KINDS, type Share } from "@/lib/loans";
import { fromCents, printedCents, type Cents } from "./amounts";
import { AS_PRINTED, exactly, over, overlap, rounded, times, type Fraction } from "./holdings";
import { plainNumber } from "./numbers";
import { addDays } from "./periods";
import { accountFields, accountProblems, date } from "./statement";
import { countMissingFigures, printsName } from "./value";

const positive = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Must look like "1234.50" or "1234"');
const rate = z.string().regex(/^\d{1,2}(\.\d{1,6})?$/, 'Must look like "1.25" or "2"');
const IF_PRINTED = `${AS_PRINTED} Null if not printed.`;

/** What Claude read in an interest notice or a yearly statement of a loan. */
export const loanReading = z
  .object(accountFields)
  .omit({ expected_pensions: true })
  .extend({
    account_last_digits: accountFields.account_last_digits.describe(
      "The last four digits, if no number is printed in full or it has fewer than six digits. Otherwise null.",
    ),
    account_type: z.enum(["mortgage", "loan"]).describe("mortgage: for a house or a flat. loan: any other."),
    date: date.describe("The day the debt is for. If none is printed, the day the document was made."),
    debt: positive.describe(
      `What is owed on that day, before the repayment this document asks for: never what will be left after it. "0" if it is paid off. ${AS_PRINTED}`,
    ),
    rate: rate
      .nullable()
      .describe(
        `The yearly interest rate on that day, in percent, without the sign for percent. With SARON, the whole rate, margin included. ${IF_PRINTED}`,
      ),
    rate_kind: z
      .enum(RATE_KINDS)
      .nullable()
      .describe(
        "fixed: the same until a day. saron: follows SARON, as the document says. variable: the bank can change it at any time. Null if the document doesn't say.",
      ),
    margin: rate
      .nullable()
      .describe(`With SARON, the percent a year that the bank adds to it ("Marge"). Otherwise null. ${IF_PRINTED}`),
    interest: z
      .array(
        z.object({
          debt: positive.describe(`The debt this interest is for. ${AS_PRINTED}`),
          rate: rate.nullable().describe(`Its yearly rate in percent. ${IF_PRINTED}`),
          days: z.number().int().min(1).max(400).nullable().describe("For how many days, only if printed."),
          amount: positive.describe(`The interest. ${AS_PRINTED}`),
        }),
      )
      .max(50)
      .describe(
        "Each part of the interest, the oldest first: several if the rate or the debt changed. Only of this loan, not of others in the same document. Empty if no interest is printed.",
      ),
    interest_from: date.nullable().describe("The first day the interest is for. Null if not printed."),
    interest_to: date.nullable().describe("The last day the interest is for. Null if not printed."),
    repayment: positive
      .nullable()
      .describe(`What this document asks to pay back of the debt, without interest. ${IF_PRINTED}`),
    fees: positive.nullable().describe(`The fees it asks for. ${IF_PRINTED}`),
    amount_due: positive.nullable().describe(`Interest, repayment and fees together. ${IF_PRINTED}`),
    due_day: date.nullable().describe("The day it has to be paid. Null if not printed."),
    fixed_until: date
      .nullable()
      .describe("The last day a fixed rate holds. Null if not printed, and always with SARON or a variable rate."),
    borrowers: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(100).describe("As printed, without the address."),
          share: z
            .string()
            .regex(/^(\d{1,5}\/\d{1,5}|\d{1,3}(\.\d{1,4})?)$/, 'Must look like "1/2" or, for percent, "50"')
            .nullable()
            .describe(
              'Their share of the debt as printed: a fraction such as "1/2", or percent without its sign. Null if not printed.',
            ),
        }),
      )
      .max(20)
      .describe("Everyone who owes this loan, as the document says. Not who only receives the letter."),
  });
export type LoanReading = z.infer<typeof loanReading>;

const SHARED = { file: true, bank: true, currency: true, holder_name: true, date: true } as const;

/** What Claude read in one document about several loans, such as a mortgage in parts ("Tranchen"). */
export const loansReading = loanReading.pick(SHARED).extend({
  total_debt: positive.nullable().describe(`What is owed on all loans together. ${IF_PRINTED}`),
  total_amount_due: positive.nullable().describe(`What has to be paid for all loans together. ${IF_PRINTED}`),
  loans: z
    .array(loanReading.omit(SHARED))
    .min(2)
    .max(20)
    .describe("Every loan or part in the document, each with only what the document says about it, never a total."),
});
export type LoansReading = z.infer<typeof loansReading>;

const ZERO = BigInt(0);
const abs = (cents: Cents) => (cents < ZERO ? -cents : cents);

/** In lowest terms. Null for one that is nothing, or more than all. */
function shareOf(printed: string): Share | null {
  const [above = "", below] = printed.split("/");
  const [whole = "", decimals = ""] = above.split(".");
  const [numerator, denominator] = [
    Number(whole + decimals),
    below === undefined ? 100 * 10 ** decimals.length : Number(below),
  ];
  const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
  const by = divisor(numerator, denominator);
  return numerator > 0 && numerator <= denominator
    ? { numerator: numerator / by, denominator: denominator / by }
    : null;
}

/** Whether the shares are one together. */
function isWhole(shares: Share[]): boolean {
  const [above, below] = shares.reduce(
    ([a, b], { numerator, denominator }) => [a * BigInt(denominator) + BigInt(numerator) * b, b * BigInt(denominator)],
    [ZERO, BigInt(1)],
  );
  return above === below;
}

/** What rounding explains, in hundredths of a cent: Swiss banks round interest to the nearest 5 centimes. */
const slackOf = (currency: string) => BigInt(currency === "CHF" ? 250 : 50);

/** A year has 360 or 365 days for a bank. */
const DAYS_A_YEAR = [360, 365];

/** Whether debt times rate times days is the interest. Null if the document doesn't say from what it follows. */
function isInterest({ debt, rate: yearly, days, amount }: LoanReading["interest"][number], currency: string) {
  if (yearly === null || days === null) {
    return null;
  }
  const inHundredths = (cents: Cents): Fraction => [cents < ZERO ? ZERO : cents, BigInt(10_000)];
  const interest = printedCents(amount) * BigInt(100);
  const printed = {
    low: inHundredths(interest - slackOf(currency)),
    high: inHundredths(interest + slackOf(currency)),
  };
  const ofYear = times(exactly([printedCents(debt) * BigInt(days), BigInt(100)]), rounded(yearly));
  return DAYS_A_YEAR.some((year) => overlap(over(ofYear, exactly([BigInt(year * 100), BigInt(1)])), printed));
}

/** What a checked reading comes to. */
export interface CheckedLoan {
  /** Of all parts together, null if the document has none. */
  interest: string | null;
  borrowers: { name: string; share: Share | null }[];
  /** Whether the document shows how the interest and the amount due follow from the debt. */
  isProven: boolean;
}

/**
 * Checks a document about a loan: debt times rate times days is the interest, and interest, repayment and fees are the
 * amount due. The problems go back to Claude and name only what it sent. `isDueProven`: a total proves the amount due.
 */
export function checkLoan(
  reading: LoanReading,
  today: string,
  { isDueProven = false } = {},
): { problems: string[] } | CheckedLoan {
  const { currency, debt, interest, repayment, fees, amount_due } = reading;
  const problems = accountProblems(reading);
  // A day more, because it can be tomorrow already where the bank is.
  if (reading.date > addDays(today, 1)) {
    problems.push("The date is in the future.");
  }
  if (reading.interest_from && reading.interest_to && reading.interest_from > reading.interest_to) {
    problems.push("The interest ends before it starts.");
  }
  if (reading.margin !== null && reading.rate_kind !== "saron") {
    problems.push("Only a loan that follows SARON has a margin.");
  }
  if (reading.fixed_until !== null && (reading.rate_kind === "saron" || reading.rate_kind === "variable")) {
    problems.push("Only a fixed rate has a last day.");
  }
  if (repayment !== null && printedCents(repayment) > printedCents(debt)) {
    problems.push("The repayment is more than the debt: give the debt before it.");
  }
  const follows = interest.map((part) => isInterest(part, currency));
  const wrong = follows.flatMap((isRight, i) => (isRight === false ? [i + 1] : []));
  if (wrong.length > 0) {
    problems.push(`Debt times rate times days isn't the interest. Part ${wrong.join(", ")}.`);
  }
  const total = interest.reduce((sum, { amount }) => sum + printedCents(amount), ZERO);
  const toPay = total + printedCents(repayment ?? "0") + printedCents(fees ?? "0");
  if (amount_due !== null && abs(toPay - printedCents(amount_due)) * BigInt(100) > slackOf(currency)) {
    problems.push("Interest, repayment and fees aren't the amount due.");
  }
  const borrowers = reading.borrowers.map(({ name, share }) => ({
    name,
    share: share === null ? null : shareOf(share),
  }));
  const shares = borrowers.flatMap(({ share }) => (share ? [share] : []));
  const isShared = reading.borrowers.some(({ share }) => share !== null);
  if (isShared && (shares.length < borrowers.length || !isWhole(shares))) {
    problems.push("The borrowers' shares aren't the whole debt. If the document prints them like this, give none.");
  }
  if (problems.length > 0) {
    return { problems };
  }
  const latest = interest.at(-1);
  return {
    interest: latest ? fromCents(total) : null,
    borrowers,
    isProven:
      latest !== undefined &&
      printedCents(latest.debt) === printedCents(debt) &&
      follows.every((isRight) => isRight === true) &&
      (isDueProven || amount_due !== null || (repayment === null && fees === null)),
  };
}

/** Interest, repayment and fees together. */
const toPayFor = ({ interest, repayment, fees }: LoansReading["loans"][number]): Cents =>
  interest.reduce((sum, { amount }) => sum + printedCents(amount), ZERO) +
  printedCents(repayment ?? "0") +
  printedCents(fees ?? "0");

/** Whether two loans could be taken for the same account. */
function lookAlike(a: LoansReading["loans"][number], b: LoansReading["loans"][number]): boolean {
  const numbers = a.account_numbers.map(plainNumber);
  if (b.account_numbers.some((number) => numbers.includes(plainNumber(number)))) {
    return true;
  }
  const endOf = ({ account_last_digits, account_numbers }: typeof a) =>
    account_last_digits ?? plainNumber(account_numbers[0] ?? "").slice(-4);
  return (a.account_last_digits ?? b.account_last_digits) !== null && endOf(a) === endOf(b);
}

/** Checks a document about several loans: each by itself, that they can be told apart, and the printed totals. */
export function checkLoans(
  { loans, total_debt, total_amount_due, ...shared }: LoansReading,
  today: string,
): { problems: string[] } | { loans: { reading: LoanReading; checked: CheckedLoan }[] } {
  const problems: string[] = [];
  const debt = loans.reduce((sum, loan) => sum + printedCents(loan.debt), ZERO);
  if (total_debt !== null && debt !== printedCents(total_debt)) {
    problems.push("The debts of all loans aren't the total debt.");
  }
  const toPay = loans.reduce((sum, loan) => sum + toPayFor(loan), ZERO);
  const slack = slackOf(shared.currency) * BigInt(loans.length);
  if (total_amount_due !== null && abs(toPay - printedCents(total_amount_due)) * BigInt(100) > slack) {
    problems.push("Interest, repayments and fees of all loans aren't the total amount due.");
  }
  if (loans.some((loan, i) => loans.slice(i + 1).some((other) => lookAlike(loan, other)))) {
    problems.push(
      "Two loans have the same number. Leave out a number they share. If the document gives them none of their own, call set_aside with several_accounts.",
    );
  }
  const all = loans.map((loan, i) => {
    const reading = { ...shared, ...loan };
    const checked = checkLoan(reading, today, { isDueProven: total_amount_due !== null });
    if ("problems" in checked) {
      problems.push(...checked.problems.map((problem) => `Loan ${i + 1}: ${problem}`));
      return [];
    }
    return [{ reading, checked }];
  });
  return problems.length > 0 ? { problems } : { loans: all.flat() };
}

/** What a document must contain for a reading. */
export interface PrintedLoan {
  figures: (string | null)[];
  /** As printed, a fraction or percent. */
  shares: string[];
  /** If one isn't there, the figures can still be right, so somebody is asked. */
  days: string[];
}

export function loanToBePrinted(reading: LoanReading): PrintedLoan {
  const { debt, rate: current, margin, interest, repayment, fees, amount_due, borrowers } = reading;
  const isDay = (day: string | null) => day !== null;
  return {
    figures: [
      ...[debt, current, margin, repayment, fees, amount_due],
      ...interest.flatMap((part) => [part.debt, part.rate, part.days === null ? null : String(part.days), part.amount]),
    ],
    shares: borrowers.flatMap(({ share }) => (share === null ? [] : [share])),
    days: [reading.date, reading.interest_from, reading.interest_to, reading.due_day, reading.fixed_until].filter(
      isDay,
    ),
  };
}

/** How many of the figures, shares and borrowers a document doesn't contain. */
export function countNotPrintedOf({ figures, shares }: PrintedLoan, names: string[], text: string): number {
  const fractions = shares.filter((share) => share.includes("/"));
  const isFractionPrinted = (share: string) =>
    new RegExp(`(?<![\\d/.,])${share.replace("/", " ?/ ?")}(?![\\d/])`).test(text);
  return (
    countMissingFigures([...figures, ...shares.filter((share) => !share.includes("/"))], text) +
    fractions.filter((share) => !isFractionPrinted(share)).length +
    names.filter((name) => !printsName(name, text)).length
  );
}

/** Whether a debt is what the statements before it led to expect, with what was planned since. */
export function isExpectedDebt(statement: Debt, existing: Debt[], plans: Plan[] = [], extras: Extra[] = []): boolean {
  const before = existing
    .filter(({ lastDay }) => lastDay < statement.lastDay)
    .sort((a, b) => b.lastDay.localeCompare(a.lastDay));
  return leadsTo(statement, before, plans, extras);
}
