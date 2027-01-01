import { z } from "zod";

const printed = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Must look like "24000" or "24000.50"')
  .nullable();

/** What a document expects somebody to get once they retire. Only to show: it never counts as money they have. */
export const expectedPensions = z
  .array(
    z.object({
      age_years: z.number().int().min(50).max(80).describe("The age it starts at, only if the age itself is printed."),
      age_months: z.number().int().min(0).max(11).describe("Months on top of the years, usually 0."),
      pension: printed.describe("The old-age pension. Exactly as printed. Null if none is printed for this age."),
      per: z.enum(["month", "year"]).describe("Whether that pension is for a month or a year."),
      capital: printed.describe("What is paid out at once instead. Exactly as printed. Null if not printed."),
    }),
  )
  .max(20)
  .optional()
  .describe(
    "Only for money for retirement whose document prints a pension or capital expected at an age: one for each age. If it assumes several interest rates or returns, take the lowest. No pensions for disability, survivors or children.",
  );
export type ExpectedPension = NonNullable<z.infer<typeof expectedPensions>>[number];

/** What is wrong with them by themselves. */
export function pensionProblems(pensions: ExpectedPension[]): string[] {
  const problems = [];
  if (pensions.some(({ pension, capital }) => pension === null && capital === null)) {
    problems.push("An expected pension needs a pension or a capital; leave out an age without either.");
  }
  if (new Set(pensions.map(({ age_years, age_months }) => age_years * 12 + age_months)).size < pensions.length) {
    problems.push("Give each age of the expected pensions once.");
  }
  return problems;
}
