/** Checks what Claude read in a document, before the document itself: whether the figures add up. */
import "server-only";
import { z } from "zod";
import { checkHoldings, currenciesToConvert, holdingsReading, type HoldingsReading } from "@/lib/import/holdings";
import {
  checkLoan,
  checkLoans,
  loanReading,
  loansReading,
  type LoanReading,
  type LoansReading,
} from "@/lib/import/loan";
import {
  accountsProblems,
  accountsReading,
  readingProblems,
  statementReading,
  type AccountsReading,
  type FileRef,
  type StatementReading,
} from "@/lib/import/statement";
import { checkTrades, currenciesOfTrade, tradesReading, type TradesReading } from "@/lib/import/trades";
import { valueProblems, valueReading, type ValueReading } from "@/lib/import/value";
import { ratesOn } from "@/server/currencies";
import type { PreparedStatement, PreparedTrades } from "@/server/db/schema";
import { NOTED, noteProblems } from "./dry-run";
import { hasTooManyMisfits, settledFiles, TOO_MANY_MISFITS } from "./store";
import { depotCurrencies } from "./trades";
import {
  prepare,
  prepareAccounts,
  prepareHoldings,
  prepareLoan,
  prepareLoans,
  prepareTrades,
  prepareValue,
} from "./uploads";

type Prepared = PreparedStatement | PreparedTrades;
type Checked = { problems: string[] } | { read: Prepared[] };

const today = () => new Date().toISOString().slice(0, 10);

const orProblems = (problems: string[], read: () => Prepared[]): Checked =>
  problems.length > 0 ? { problems } : { read: read() };

export const checkStatement = (reading: StatementReading) =>
  orProblems(readingProblems(reading, today()), () => [prepare(reading)]);

export const checkAccounts = (reading: AccountsReading) =>
  orProblems(accountsProblems(reading, today()), () => prepareAccounts(reading));

export async function checkPositions(reading: HoldingsReading): Promise<Checked> {
  const toConvert = currenciesToConvert(reading);
  const rates = toConvert.length > 0 ? await ratesOn(reading.date, toConvert) : null;
  const checked = checkHoldings(reading, rates, today());
  return "problems" in checked ? checked : { read: [prepareHoldings(reading, checked)] };
}

export const checkValue = (reading: ValueReading) =>
  orProblems(valueProblems(reading, today()), () => [prepareValue(reading)]);

export function checkOneLoan(reading: LoanReading): Checked {
  const checked = checkLoan(reading, today());
  return "problems" in checked ? checked : { read: [prepareLoan(reading, checked)] };
}

export function checkSeveralLoans(reading: LoansReading): Checked {
  const checked = checkLoans(reading, today());
  return "problems" in checked ? checked : { read: prepareLoans(reading, checked.loans) };
}

export async function checkDepotTrades(reading: TradesReading): Promise<Checked> {
  const rates = [];
  for (const trade of reading.trades) {
    const toConvert = currenciesOfTrade(trade);
    rates.push(toConvert.length > 0 ? await ratesOn(trade.date, toConvert) : null);
  }
  const checked = checkTrades(reading, rates, today());
  return "problems" in checked ? checked : { read: [prepareTrades(reading, checked.trades, await depotCurrencies())] };
}

/** What goes on to be compared with its document, or else what Claude hears right away. */
export async function admit(
  file: FileRef,
  checked: Checked,
  dryRunId: string | null,
): Promise<{ read: Prepared[] } | { answer: object }> {
  if ("problems" in checked) {
    if (dryRunId) {
      await noteProblems(dryRunId, file, checked.problems);
    }
    return { answer: { status: "read_again", problems: checked.problems } };
  }
  const settled = (await settledFiles([file])).get(file.id);
  if (settled) {
    return { answer: dryRunId ? NOTED : settled };
  }
  return !dryRunId && (await hasTooManyMisfits()) ? { answer: TOO_MANY_MISFITS } : checked;
}

const reader =
  <Reading extends { file: FileRef }>(
    schema: z.ZodType<Reading>,
    check: (reading: Reading) => Checked | Promise<Checked>,
  ) =>
  async (input: unknown, dryRunId: string | null) => {
    const { data, error } = schema.safeParse(input);
    // Not noted in a dry run: without a valid form, it may not even say which file it is of.
    return error
      ? { answer: { status: "read_again", problems: [z.prettifyError(error)] } }
      : admit(data.file, await check(data), dryRunId);
  };

/** By the tool that takes the same reading. */
const READERS = {
  submit_reading: reader(statementReading, checkStatement),
  submit_accounts: reader(accountsReading, checkAccounts),
  submit_holdings: reader(holdingsReading, checkPositions),
  submit_value: reader(valueReading, checkValue),
  submit_loan: reader(loanReading, checkOneLoan),
  submit_loans: reader(loansReading, checkSeveralLoans),
  submit_trades: reader(tradesReading, checkDepotTrades),
};

const withTool = z.looseObject({ tool: z.enum(Object.keys(READERS) as (keyof typeof READERS)[]) });

/** A reading that came as a file instead of through a tool. */
export async function admitFile(json: string, dryRunId: string | null): ReturnType<typeof admit> {
  let input: unknown;
  try {
    input = JSON.parse(json);
  } catch {
    return { answer: { status: "read_again", problems: ["The reading isn't valid JSON."] } };
  }
  const { data, error } = withTool.safeParse(input);
  return error
    ? { answer: { status: "read_again", problems: [z.prettifyError(error)] } }
    : READERS[data.tool](data, dryRunId);
}
