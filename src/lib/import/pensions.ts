import { z } from "zod";
import { SCENARIOS } from "@/lib/pensions";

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
      is_regular_age: z
        .boolean()
        .describe(
          'Whether the document calls this the ordinary age to retire, such as "ordentliches Pensionsalter", "Referenzalter" or "Regelaltersgrenze". False if it doesn\'t say, and for the end of a contract.',
        ),
      scenario: z
        .enum(SCENARIOS)
        .describe(
          "guaranteed: only if the document says so. low, medium, high: if it names them, such as pessimistic or optimistic. expected: otherwise, also if they differ only in the rate.",
        ),
      rate: z
        .string()
        .regex(/^-?\d{1,2}(\.\d{1,4})?$/, 'Must look like "1.25", "2" or "-1.5"')
        .nullable()
        .describe(
          "The yearly interest or return it assumes, in percent. Exactly as printed, without the sign for percent. Null if not printed. Not the conversion rate of a pension.",
        ),
      pension: printed.describe("The old-age pension. Exactly as printed. Null if none is printed for this age."),
      per: z.enum(["month", "year"]).describe("Whether that pension is for a month or a year."),
      capital: printed.describe("What is paid out at once instead. Exactly as printed. Null if not printed."),
    }),
  )
  .max(100)
  .optional()
  .describe(
    "Only for money for retirement whose document prints a pension or capital expected at an age: every forecast at every age, such as a guaranteed, a cautious and an optimistic one. No pensions for disability, survivors or children.",
  );
export type ExpectedPension = NonNullable<z.infer<typeof expectedPensions>>[number];

/** What is wrong with them by themselves. */
export function pensionProblems(pensions: ExpectedPension[]): string[] {
  const problems = [];
  if (pensions.some(({ pension, capital }) => pension === null && capital === null)) {
    problems.push("An expected pension needs a pension or a capital; leave out an age without either.");
  }
  const keys = pensions.map(({ age_years, age_months, scenario, rate }) =>
    [age_years, age_months, scenario, rate && Number(rate)].join(" "),
  );
  if (new Set(keys).size < pensions.length) {
    problems.push("Give each forecast once: two at the same age need another scenario or rate.");
  }
  const regular = pensions.filter((each) => each.is_regular_age).map((each) => each.age_years * 12 + each.age_months);
  if (new Set(regular).size > 1) {
    problems.push("Only one age can be the ordinary one to retire, in every forecast.");
  }
  return problems;
}
