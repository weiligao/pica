import { z } from "zod";
import { fromCents, printedCents, timesPrinted } from "./amounts";
import { AS_PRINTED, value } from "./holdings";
import { addDays } from "./periods";
import { accountFields, accountProblems, date } from "./statement";

const positive = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Must look like "1234.50" or "1234"');
const IN_YEAR = `In the year up to that day, not since the start or for the year ahead. ${AS_PRINTED} Null if not printed like this.`;

/** What Claude read in a document that only says what an account was worth on one day. */
export const valueReading = z.object({
  ...accountFields,
  account_last_digits: accountFields.account_last_digits.describe(
    "The last four digits, if no number is printed in full or it has fewer than six digits. Null otherwise, also if none is printed at all.",
  ),
  account_type: z
    .enum(["pension_fund", "life_insurance", "pension"])
    .describe(
      "pension_fund: from work. pension: any other contract for retirement, such as a Riester contract or vested benefits.",
    ),
  date: date.describe("The day the value is for, not the day the document was made."),
  value: positive.describe(
    `What could be taken along or paid out on that day. Pension fund: the vested benefit ("Austrittsleistung"). Life insurance: the surrender value ("Rückkaufswert"). Riester: the capital so far ("gebildetes Kapital"). Never a projection, an insured sum or the premiums paid. ${AS_PRINTED}`,
  ),
  surplus: positive
    .nullable()
    .describe(
      `Only for a life insurance that prints, apart from the value and not included in it, a surplus paid out with it: that surplus. ${AS_PRINTED} Otherwise null.`,
    ),
  paid_in: positive.nullable().describe(`What was paid in, by everybody together, without the allowances. ${IN_YEAR}`),
  allowances: positive.nullable().describe(`The state's allowances, as for a Riester contract. ${IN_YEAR}`),
  interest: value.nullable().describe(`Interest, returns and surplus credited. ${IN_YEAR}`),
});
export type ValueReading = z.infer<typeof valueReading>;

/** What is wrong with a reading by itself. Nothing in it proves the value, so somebody is always asked. */
export function valueProblems(reading: ValueReading, today: string): string[] {
  const problems = accountProblems(reading, { canBeByName: true });
  // A day more, because it can be tomorrow already where the sender is.
  if (reading.date > addDays(today, 1)) {
    problems.push("The date is in the future.");
  }
  if (reading.surplus !== null && reading.account_type !== "life_insurance") {
    problems.push("Only a life insurance has a surplus apart from its value.");
  }
  return problems;
}

/** What the account was worth. */
export const worthOn = ({ value: main, surplus }: Pick<ValueReading, "value" | "surplus">): string =>
  fromCents(printedCents(main) + printedCents(surplus ?? "0"));

/** How many of the figures a document doesn't print like this. Zero isn't always printed. */
export const countMissingFigures = (figures: (string | null)[], text: string): number =>
  [...new Set(figures)].filter((figure) => figure !== null && /[1-9]/.test(figure) && timesPrinted(figure, text) === 0)
    .length;

/** A name as it is recognized, however it is written: without accents, and in any order. */
export const nameWords = (name: string): string[] =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort();

/** Whether every word of a name is printed. */
export function printsName(name: string, text: string): boolean {
  const printed = new Set(nameWords(text));
  return nameWords(name).every((word) => printed.has(word));
}
