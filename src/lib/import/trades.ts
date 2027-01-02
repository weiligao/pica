import { z } from "zod";
import type { Rates } from "@/lib/currency";
import { TRADE_KINDS, type TradeKind } from "@/lib/trades";
import { fromCents, printedCents, type Cents } from "./amounts";
import type { OtherKind } from "./document";
import {
  AS_PRINTED,
  exactly,
  fractionOf,
  isIsin,
  measured,
  over,
  overlap,
  plus,
  roughRate,
  rounded,
  times,
  type Fraction,
  type PrintedHoldings,
  type Range,
} from "./holdings";
import { addDays } from "./periods";
import { AS_CODE, accountFields, accountProblems, currency, date, otherReading } from "./statement";

const figure = z.string().regex(/^\d{1,12}(\.\d{1,8})?$/, 'Must look like "98.25" or "98"');
const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Must look like "1234.50" or "1234", never negative');
const IF_PRINTED = `${AS_PRINTED} Null if not printed.`;

/** `swiss_tax`: the Swiss withholding tax, which a tax return asks for apart from any other. */
const CHARGES = ["fee", "swiss_tax", "other_tax"] as const;

/** What Claude read in a document about purchases, sales, payouts or fees of a depot. */
export const tradesReading = z.object({
  file: accountFields.file,
  bank: accountFields.bank,
  account_numbers: accountFields.account_numbers.describe(
    "The numbers of the depot or Säule 3a printed in full, the depot's own first. Not that of the account the money comes from or goes to. Empty if only the last digits are printed.",
  ),
  account_last_digits: accountFields.account_last_digits,
  title: otherReading.shape.title,
  date: date.describe("The date printed on the document."),
  trades: z
    .array(
      z.object({
        kind: z
          .enum(TRADE_KINDS)
          .describe(
            "sell: also a bond or fund paid back. income: a dividend, a payout of a fund, or a bond's interest. fee: charged for keeping the depot or managing it, not for a single trade, and never an estimate or a yearly sum from a cost report. transfer_in, transfer_out: units moved from or to another depot. exchange_in, exchange_out: units that came or went by a split, a merger, a spin-off or the like, without money; with a merger, one of each.",
          ),
        date: date.describe(
          "The day of the trade, not the one it was booked or paid. For income the day it was paid, for a fee the last day it is for.",
        ),
        name: z
          .string()
          .trim()
          .min(1)
          .max(200)
          .describe(
            "The security as printed, on one line, without numbers that identify it. For a fee, what it is for.",
          ),
        isin: z
          .string()
          .regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/)
          .nullable()
          .describe("Its ISIN, without spaces. Null if none is printed."),
        units: figure
          .nullable()
          .describe(
            `How many, or the nominal value of a bond. For income, how many it was paid for. With a split, only how many were added. ${IF_PRINTED}`,
          ),
        price: figure
          .nullable()
          .describe(`The price of one; for income, what was paid for one, before taxes. ${IF_PRINTED}`),
        currency: currency.describe(
          `The currency of the price. If no price is printed, that of the amount. ${AS_CODE}`,
        ),
        price_in_percent: z.boolean().describe("Whether the price is in percent of the nominal value, as for bonds."),
        accrued_interest: money
          .nullable()
          .describe(`For a bond, interest since the last payment, in the currency of the price. ${IF_PRINTED}`),
        charges: z
          .array(
            z.object({
              kind: z
                .enum(CHARGES)
                .describe(
                  'fee: what the trade cost, such as commission, exchange fees and stamp duty ("Umsatzabgabe", "Stempelsteuer"). swiss_tax: the Swiss withholding tax ("Verrechnungssteuer"). other_tax: any other tax on income or a gain, such as foreign withholding tax or "Kapitalertragsteuer".',
                ),
              amount: money.describe(AS_PRINTED),
              currency,
            }),
          )
          .max(20)
          .describe("Everything added to a purchase, or taken off a sale or income, line by line. Empty for a fee."),
        exchange_rate: figure
          .nullable()
          .describe(
            `The printed rate between the currency of the price and that of the amount. ${AS_PRINTED} Null if none is printed, if it is for more than one unit, or if both are the same.`,
          ),
        amount: money
          .nullable()
          .describe(
            `What was paid or received in the end, after all charges; for a fee, the fee. Never negative. ${AS_PRINTED} Null only for a transfer or an exchange without an amount.`,
          ),
        amount_currency: currency,
        reference: z
          .string()
          .regex(/^[A-Za-z0-9][A-Za-z0-9 ./-]{3,44}$/)
          .nullable()
          .describe("The number of the order or trade, as printed. Null if there is none."),
      }),
    )
    .min(1)
    .max(100)
    .describe("Every one in the document, in the order printed. Never a canceled one."),
});
export type TradesReading = z.infer<typeof tradesReading>;
type Trade = TradesReading["trades"][number];

const ZERO = BigInt(0);
const TWO = BigInt(2);

/** Whether money has to be given for this kind. */
const needsAmount = (kind: TradeKind) => ["buy", "sell", "income", "fee"].includes(kind);

/** What a trade with money comes to, in the currency of its amount. */
export interface CheckedTrade {
  fees: string;
  swissTax: string;
  otherTax: string;
  /** Whether the amount follows from units, price and charges. */
  isProven: boolean;
  /** Whether it only fits roughly, with the rate of the European Central Bank. */
  isConverted: boolean;
}

/** The currencies to convert a trade with stored rates, as it prints none. */
export const currenciesOfTrade = ({ currency: own, amount_currency, exchange_rate }: Trade): string[] =>
  own === amount_currency || exchange_rate !== null ? [] : [own, amount_currency];

interface Rate {
  range: Range;
  /** To convert charges with. */
  exact: Fraction;
}

/** From the price's currency to the amount's, in each way it can be meant. */
function ratesOf(trade: Trade, stored: Rates | null): Rate[] {
  const { currency: own, amount_currency, exchange_rate } = trade;
  const one: Fraction = [BigInt(1), BigInt(1)];
  if (own === amount_currency) {
    return [{ range: exactly(one), exact: one }];
  }
  if (exchange_rate !== null) {
    const [a, b] = fractionOf(exchange_rate);
    // Banks print it either way around.
    return [
      { range: measured(exchange_rate), exact: [a, b] },
      { range: over(exactly(one), measured(exchange_rate)), exact: [b, a] },
    ];
  }
  const range = roughRate(own, amount_currency, stored);
  if (!range) {
    return [];
  }
  const [[a, b], [c, d]] = [range.low, range.high];
  return [{ range, exact: [a * d + c * b, TWO * b * d] }];
}

const converted = (cents: Cents, [a, b]: Fraction): Cents => (cents * a * TWO + b) / (b * TWO);

/** Less than nothing counts as nothing: an amount is never negative. */
function minus(a: Range, b: Range): Range {
  const less = ([p, q]: Fraction, [r, s]: Fraction): Fraction => {
    const top = p * s - r * q;
    return [top > ZERO ? top : ZERO, q * s];
  };
  return { low: less(a.low, b.high), high: less(a.high, b.low) };
}

/** Swiss banks round to 5 centimes; others may have rounded each step to the cent. */
function paid(amount: string, currencyOfAmount: string): Range {
  const slack: Range = exactly([BigInt(currencyOfAmount === "CHF" ? 3 : 2), BigInt(100)]);
  const printed = rounded(amount);
  return { low: minus(printed, slack).low, high: plus(printed, slack).high };
}

function checkTrade(trade: Trade, stored: Rates | null): { problem: string } | CheckedTrade {
  const { kind, units, price, currency: own, amount, amount_currency, charges, accrued_interest } = trade;
  const nothing = { fees: "0.00", swissTax: "0.00", otherTax: "0.00", isConverted: false };
  if (kind === "fee" && amount !== null) {
    // Nothing else in the document says that it is right.
    return { ...nothing, fees: fromCents(printedCents(amount)), isProven: false };
  }
  if (amount === null || !needsAmount(kind)) {
    return { ...nothing, isProven: units !== null };
  }
  const gross =
    units === null || price === null
      ? null
      : times(times(measured(units), measured(price)), exactly([BigInt(1), BigInt(trade.price_in_percent ? 100 : 1)]));
  const combine = kind === "buy" ? plus : minus;
  const withCharges = (start: Range, inCurrency: string) =>
    charges
      .filter((charge) => charge.currency === inCurrency)
      .reduce((total, charge) => combine(total, rounded(charge.amount)), start);
  const fits = ({ range }: Rate) => {
    if (!gross) {
      return true;
    }
    const before = accrued_interest === null ? gross : plus(gross, rounded(accrued_interest));
    const inOwn = own === amount_currency ? before : withCharges(before, own);
    return overlap(withCharges(times(inOwn, range), amount_currency), paid(amount, amount_currency));
  };
  const rate = ratesOf(trade, stored).find(fits);
  const isForeignCharge = charges.some((charge) => charge.currency !== amount_currency);
  if (!rate && (gross || isForeignCharge)) {
    return {
      problem:
        own === amount_currency || trade.exchange_rate !== null
          ? "Units times price, with the charges and converted if needed, isn't the amount."
          : "Without a printed exchange rate, units times price doesn't come close to the amount.",
    };
  }
  const sumOf = (of: (typeof CHARGES)[number]) =>
    fromCents(
      charges
        .filter((charge) => charge.kind === of)
        .reduce((total, charge) => {
          const cents = printedCents(charge.amount);
          return total + (charge.currency === amount_currency || !rate ? cents : converted(cents, rate.exact));
        }, ZERO),
    );
  return {
    ...{ fees: sumOf("fee"), swissTax: sumOf("swiss_tax"), otherTax: sumOf("other_tax") },
    isProven: gross !== null,
    isConverted: own !== amount_currency && trade.exchange_rate === null,
  };
}

/** Checks each trade: units times price, with charges, is its amount. `stored`: the rates of each trade's day, if needed. */
export function checkTrades(
  reading: TradesReading,
  stored: (Rates | null)[],
  today: string,
): { problems: string[] } | { trades: CheckedTrade[] } {
  const problems = accountProblems({ ...reading, holder_name: null, expected_pensions: [] });
  const report = (isWrong: (trade: Trade) => boolean, problem: string) => {
    const numbers = reading.trades.flatMap((trade, i) => (isWrong(trade) ? [i + 1] : []));
    if (numbers.length > 0) {
      problems.push(`${problem} Trade ${numbers.join(", ")}.`);
    }
  };
  // A day more, because it can be tomorrow already where the bank is.
  report(({ date: day }) => day > addDays(today, 1), "The date is in the future.");
  report(({ isin }) => isin !== null && !isIsin(isin), "An ISIN is misread, as its last digit doesn't fit.");
  report(({ kind, amount }) => needsAmount(kind) && amount === null, "The amount is missing.");
  report(
    ({ kind, units }) => !["income", "fee"].includes(kind) && !/[1-9]/.test(units ?? ""),
    "How many units came or went is missing.",
  );
  report(
    ({ kind, units, price, charges }) => kind === "fee" && (units !== null || price !== null || charges.length > 0),
    "A fee has no units, price or charges, only its amount.",
  );
  report(
    ({ kind, charges, accrued_interest }) => !needsAmount(kind) && (charges.length > 0 || accrued_interest !== null),
    "A transfer or an exchange has no charges: give a fee for it as one of its own.",
  );
  report(
    ({ exchange_rate, currency: own, amount_currency }) =>
      exchange_rate !== null && (own === amount_currency || !/[1-9]/.test(exchange_rate)),
    "Give an exchange rate only between two currencies, and never zero.",
  );
  report(
    ({ charges, currency: own, amount_currency }) =>
      charges.some((charge) => charge.currency !== own && charge.currency !== amount_currency),
    "A charge has to be in the currency of the price or of the amount.",
  );
  if (problems.length > 0) {
    return { problems };
  }
  const checked = reading.trades.map((trade, i) => checkTrade(trade, stored[i] ?? null));
  const wrong = checked.flatMap((each, i) => ("problem" in each ? [`${each.problem} Trade ${i + 1}.`] : []));
  return wrong.length > 0
    ? { problems: wrong }
    : { trades: checked.flatMap((each) => ("problem" in each ? [] : [each])) };
}

/** What the document must contain. An amount as often as there are trades with it, every other figure once. */
export function tradesToBePrinted({ trades }: TradesReading): PrintedHoldings {
  const found = new Map<string, number>();
  for (const { amount } of trades) {
    if (amount !== null) {
      found.set(amount, (found.get(amount) ?? 0) + 1);
    }
  }
  const others = trades.flatMap(({ units, price, exchange_rate, accrued_interest, charges }) => [
    ...[units, price, exchange_rate, accrued_interest],
    ...charges.map((charge) => charge.amount),
  ]);
  for (const each of others) {
    if (each !== null) {
      found.set(each, found.get(each) ?? 1);
    }
  }
  return {
    figures: [...found].filter(([each]) => /[1-9]/.test(each)),
    isins: [...new Set(trades.flatMap(({ isin }) => isin ?? []))],
  };
}

/** What to file the document as. */
export function documentKindOf(
  trades: { kind: TradeKind }[],
): Extract<OtherKind, "trade" | "dividend" | "cost_information"> {
  if (trades.some(({ kind }) => kind !== "income" && kind !== "fee")) {
    return "trade";
  }
  return trades.some(({ kind }) => kind === "income") ? "dividend" : "cost_information";
}
