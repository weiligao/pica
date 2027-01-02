import { z } from "zod";
import type { Rates } from "@/lib/currency";
import { HOLDING_CLASSES } from "@/lib/holdings";
import { fromCents, printedCents, timesPrinted } from "./amounts";
import { plainNumber } from "./numbers";
import { addDays } from "./periods";
import { accountFields, accountProblems, date, fullNumber } from "./statement";

export const AS_PRINTED = "Exactly as printed, with all its decimals and without separators between thousands.";
export const value = z.string().regex(/^-?\d{1,12}(\.\d{1,2})?$/, 'Must look like "1234.50", "1234" or "-1234.50"');
const figure = z.string().regex(/^-?\d{1,12}(\.\d{1,8})?$/, 'Must look like "12.345", "12" or "-12.345"');
const positive = z.string().regex(/^\d{1,12}(\.\d{1,8})?$/, 'Must look like "98.25" or "98"');
const currency = z.string().regex(/^[A-Z]{3}$/);

/** What Claude read in a depot statement: what an account held on one day. */
export const holdingsReading = z.object({
  ...accountFields,
  account_type: z
    .enum(["securities", "pension", "life_insurance", "other"])
    .describe(
      "pension: money for retirement in one's own contract, such as a Säule 3a or a Riester contract, also if it is invested in funds. life_insurance: also if it is invested in funds.",
    ),
  currency: currency.describe("The currency of the total."),
  date: date.describe("The day the values are for, not the day the document was made."),
  total: value.describe(`The printed total of all positions given. ${AS_PRINTED}`),
  positions: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200).describe("As printed, on one line, without numbers that identify it."),
        isin: z
          .string()
          .regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/)
          .nullable()
          .describe("Its ISIN, without spaces. Null if none is printed."),
        class: z
          .enum(HOLDING_CLASSES)
          .describe("What it invests in, so a fund for shares is shares. mixed: a fund for several of them."),
        units: figure
          .nullable()
          .describe(
            `How many, or the nominal value of a bond. For cash, the amount in its own currency. ${AS_PRINTED} Null if not printed.`,
          ),
        price: positive
          .nullable()
          .describe(`The price of one on that day. ${AS_PRINTED} Null for cash, or if not printed.`),
        currency: currency.describe("The currency of the price, or of the cash."),
        price_in_percent: z.boolean().describe("Whether the price is in percent of the nominal value, as for bonds."),
        exchange_rate: positive
          .nullable()
          .describe(
            `The printed rate between the currency of the price and that of the total. ${AS_PRINTED} Null if none is printed, if it is for more than one unit, or if both currencies are the same.`,
          ),
        value: value.describe(`Its value in the currency of the total. ${AS_PRINTED}`),
        accrued_interest: z
          .string()
          .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Must look like "12.50"')
          .nullable()
          .describe(
            `Interest on a bond since the last payment, in the currency of the total, if the total includes it. ${AS_PRINTED} Otherwise null.`,
          ),
        purchase_price: positive
          .nullable()
          .describe(`What one cost when it was bought. ${AS_PRINTED} Null if not printed.`),
        cash_account_number: fullNumber
          .nullable()
          .describe(
            "Only for cash on an account with a number of its own, such as the depot's cash account: that number. Otherwise null.",
          ),
      }),
    )
    .max(500)
    .describe("Every position in the order printed, also cash if the total includes it."),
});
export type HoldingsReading = z.infer<typeof holdingsReading>;
type Position = HoldingsReading["positions"][number];

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const HUNDRED = BigInt(100);

const abs = (number: bigint) => (number < ZERO ? -number : number);

/** A fraction that is never negative, as a bigint above and one below: never a JavaScript number. */
export type Fraction = [bigint, bigint];
/** What a printed figure can stand for, without its sign. */
export interface Range {
  low: Fraction;
  high: Fraction;
}

const multiply = ([a, b]: Fraction, [c, d]: Fraction): Fraction => [a * c, b * d];
const divide = ([a, b]: Fraction, [c, d]: Fraction): Fraction => [a * d, b * c];
const add = ([a, b]: Fraction, [c, d]: Fraction): Fraction => [a * d + c * b, b * d];
const isAtMost = ([a, b]: Fraction, [c, d]: Fraction) => a * d <= c * b;

export const exactly = (number: Fraction): Range => ({ low: number, high: number });
export const times = (a: Range, b: Range): Range => ({ low: multiply(a.low, b.low), high: multiply(a.high, b.high) });
export const over = (a: Range, b: Range): Range => ({ low: divide(a.low, b.high), high: divide(a.high, b.low) });
export const plus = (a: Range, b: Range): Range => ({ low: add(a.low, b.low), high: add(a.high, b.high) });
export const overlap = (a: Range, b: Range) => isAtMost(a.low, b.high) && isAtMost(b.low, a.high);

/** Rounding explains at most half of the last printed digit. */
export function rounded(printed: string): Range {
  const [whole = "", decimals = ""] = printed.replace("-", "").split(".");
  const doubled = BigInt(whole + decimals) * TWO;
  const unit = BigInt(10) ** BigInt(decimals.length) * TWO;
  return { low: [doubled > ZERO ? doubled - ONE : ZERO, unit], high: [doubled + ONE, unit] };
}

export const fractionOf = (rate: string): Fraction => {
  const [whole = "", decimals = ""] = rate.split(".");
  return [BigInt(whole + decimals), BigInt(10) ** BigInt(decimals.length)];
};

/** Units, prices and rates: a whole number of them is exact, as in "100 shares". */
export const measured = (printed: string): Range =>
  printed.includes(".") ? rounded(printed) : exactly([BigInt(printed.replace("-", "")), ONE]);

/** What one unit of a currency is worth in another by stored rates, give or take 1%: a bank has its own rate. */
export function roughRate(from: string, to: string, rates: Rates | null): Range | null {
  const perEuro: Record<string, string | undefined> = { ...rates?.perEuro, EUR: "1" };
  const [own, target] = [perEuro[from], perEuro[to]];
  if (!own || !target) {
    return null;
  }
  const rate = over(exactly(fractionOf(target)), exactly(fractionOf(own)));
  return { low: multiply(rate.low, [BigInt(99), HUNDRED]), high: multiply(rate.high, [BigInt(101), HUNDRED]) };
}

/** What a position must be worth, in each way its figures can be meant. Null if they don't say. */
function worthOf(position: Position, total: string, rates: Rates | null): { worth: Range[]; isRough: boolean } | null {
  const { class: kind, units, price, currency: own, price_in_percent, exchange_rate } = position;
  if (units === null || (price === null && kind !== "cash")) {
    return null;
  }
  const priced = price === null ? measured(units) : times(measured(units), measured(price));
  const inOwn = price_in_percent ? over(priced, exactly([HUNDRED, ONE])) : priced;
  if (own === total) {
    return { worth: [inOwn], isRough: false };
  }
  if (exchange_rate !== null) {
    // Banks print it either way around.
    const rate = measured(exchange_rate);
    return { worth: [times(inOwn, rate), over(inOwn, rate)], isRough: false };
  }
  const rough = roughRate(own, total, rates);
  return rough && { worth: [times(inOwn, rough)], isRough: true };
}

/** The last digit of an ISIN follows from the others, which finds most misread ones. */
export function isIsin(isin: string): boolean {
  const digits = [...isin].map((character) => parseInt(character, 36)).join("");
  const sum = [...digits].reverse().reduce((total, digit, i) => {
    const counted = Number(digit) * (i % 2 === 1 ? 2 : 1);
    return total + (counted > 9 ? counted - 9 : counted);
  }, 0);
  return sum % 10 === 0;
}

/** The days' rates a reading needs, as it prints none for them. */
export const currenciesToConvert = ({ currency: total, positions }: HoldingsReading): string[] => {
  const own = positions
    .filter((position) => position.currency !== total && position.exchange_rate === null)
    .map((position) => position.currency);
  return own.length > 0 ? [...new Set([...own, total])] : [];
};

/** What a checked reading comes to, in the account's currency. */
export interface CheckedHoldings {
  /** Without cash that is on an account of its own, as that has its own statements. */
  closing: string;
  /** Each position's value as it counts in the total, so with accrued interest. */
  values: string[];
  /** Whether every value follows from units and price. Otherwise only the total proves them. */
  isProven: boolean;
  /** Whether a value only fits roughly, with the rate of the European Central Bank. */
  isConverted: boolean;
}

/**
 * Checks a depot statement: units times price is each value, and all values are the total. `rates` are for positions
 * without a printed rate. The problems go back to Claude and name only what it sent.
 */
export function checkHoldings(
  reading: HoldingsReading,
  rates: Rates | null,
  today: string,
): { problems: string[] } | CheckedHoldings {
  const { currency: total, positions } = reading;
  const problems = accountProblems(reading);
  // A day more, because it can be tomorrow already where the bank is.
  if (reading.date > addDays(today, 1)) {
    problems.push("The date is in the future.");
  }
  const wrong = (isWrong: (position: Position) => boolean) =>
    positions.flatMap((position, i) => (isWrong(position) ? [i + 1] : [])).join(", ");
  const report = (numbers: string, problem: string) => {
    if (numbers) {
      problems.push(`${problem} Position ${numbers}.`);
    }
  };
  report(
    wrong(({ isin }) => isin !== null && !isIsin(isin)),
    "An ISIN is misread, as its last digit doesn't fit.",
  );
  report(
    wrong(
      ({ units, value }) =>
        units !== null && printedCents(value) !== ZERO && units.startsWith("-") !== value.startsWith("-"),
    ),
    "Units and value must have the same sign.",
  );
  report(
    wrong(
      (position) =>
        position.exchange_rate !== null && (position.currency === total || !/[1-9]/.test(position.exchange_rate)),
    ),
    "Give an exchange rate only between two currencies, and never zero.",
  );
  report(
    wrong(({ class: kind, price, cash_account_number }) =>
      kind === "cash" ? price !== null : cash_account_number !== null,
    ),
    "Cash has no price, and only cash can be on an account of its own.",
  );
  const own = reading.account_numbers.map(plainNumber);
  report(
    wrong(({ cash_account_number: number }) => number !== null && own.includes(plainNumber(number))),
    "The cash isn't on an account of its own if it has this account's number: then give null.",
  );
  if (problems.length > 0) {
    return { problems };
  }

  const worths = positions.map((position) => worthOf(position, total, rates));
  const fits = (i: number, isIncluded: boolean) => {
    const [position, worth] = [positions[i], worths[i]];
    if (!position || !worth) {
      return true;
    }
    const { value, accrued_interest } = position;
    return worth.worth.some((each) =>
      overlap(isIncluded && accrued_interest !== null ? plus(each, rounded(accrued_interest)) : each, rounded(value)),
    );
  };
  // Banks print accrued interest in the value, or next to it; the same way in the whole document.
  const ways = [false, true].filter((isIncluded) => positions.every((_, i) => fits(i, isIncluded)));
  if (ways.length === 0) {
    report(
      positions.flatMap((_, i) => (fits(i, false) || fits(i, true) ? [] : [i + 1])).join(", "),
      "Units times price, converted if needed, isn't the value.",
    );
    return { problems: problems.length > 0 ? problems : ["The accrued interest is partly in the values, partly not."] };
  }

  // Twice what rounding can explain, in cents: half a franc for each figure in whole francs, half a cent for the others.
  const slackOf = (figures: string[]) => figures.reduce((sum, each) => sum + (each.includes(".") ? 1 : 100), 0);
  for (const isIncluded of ways) {
    const values = positions.map(
      ({ value, accrued_interest }) =>
        printedCents(value) + (isIncluded || accrued_interest === null ? ZERO : printedCents(accrued_interest)),
    );
    const sum = values.reduce((all, each) => all + each, ZERO);
    const figures = positions.flatMap(({ value, accrued_interest }) =>
      isIncluded || accrued_interest === null ? [value] : [value, accrued_interest],
    );
    if (abs(sum - printedCents(reading.total)) * TWO <= BigInt(slackOf([...figures, reading.total]))) {
      const elsewhere = positions.reduce(
        (all, { cash_account_number }, i) => all + (cash_account_number === null ? ZERO : (values[i] ?? ZERO)),
        ZERO,
      );
      return {
        closing: fromCents(printedCents(reading.total) - elsewhere),
        values: values.map(fromCents),
        isProven: worths.every((worth) => worth !== null),
        isConverted: worths.some((worth) => worth?.isRough),
      };
    }
  }
  return { problems: ["The values of the positions don't add up to the total."] };
}

/** What a document must contain for a reading: figures as printed, each at least so many times, and ISINs. */
export interface PrintedHoldings {
  figures: [figure: string, times: number][];
  isins: string[];
}

/** A value as often as there are positions with it, every other figure once. Zero isn't always printed. */
export function toBePrinted({ total, positions }: HoldingsReading): PrintedHoldings {
  const times = new Map<string, number>();
  for (const { value } of positions) {
    const plain = value.replace("-", "");
    times.set(plain, (times.get(plain) ?? 0) + 1);
  }
  const others = positions.flatMap(({ units, price, exchange_rate, accrued_interest, purchase_price }) => [
    units,
    price,
    exchange_rate,
    accrued_interest,
    purchase_price,
  ]);
  for (const figure of [total, ...others]) {
    const plain = figure?.replace("-", "") ?? "0";
    times.set(plain, times.get(plain) ?? 1);
  }
  return {
    figures: [...times].filter(([figure]) => /[1-9]/.test(figure)),
    isins: [...new Set(positions.flatMap(({ isin }) => (isin === null ? [] : [isin])))],
  };
}

/** How many of the figures and ISINs a document doesn't contain. */
export function countNotPrinted({ figures, isins }: PrintedHoldings, text: string): number {
  const plain = text.replace(/\s/g, "");
  return (
    figures.filter(([figure, times]) => timesPrinted(figure, text) < times).length +
    isins.filter((isin) => !plain.includes(isin)).length
  );
}
