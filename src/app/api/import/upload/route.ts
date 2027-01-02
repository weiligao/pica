import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { amountsIn, toCents } from "@/lib/import/amounts";
import type { FlagKind } from "@/lib/import/document";
import { countNotPrinted } from "@/lib/import/holdings";
import { countNotPrintedOf } from "@/lib/import/loan";
import { isFullyPrinted, printsDay, printsLastDigits } from "@/lib/import/proof";
import { amountsToFind, withoutTransfersOfParts } from "@/lib/import/statement";
import { countMissingFigures, printsName } from "@/lib/import/value";
import type { PreparedStatement, PreparedTrades } from "@/server/db/schema";
import { isPrinted } from "@/server/import/account-number";
import { currentDryRun, noteOutcome, noteProblems, outcomeOf, STOPPED, tradesOutcomeOf } from "@/server/import/dry-run";
import { readPdf } from "@/server/import/pdf";
import { fileOf, importStatements, setAside, TOO_MANY_MISFITS } from "@/server/import/store";
import { importTrades } from "@/server/import/trades";
import { printsReference, takeUpload } from "@/server/import/uploads";

export const maxDuration = 60;

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/import/upload: compares a document with its reading and imports it. The ticket from `submit_reading` comes
 * in a header, because addresses end up in the hosting's logs. The document stays in memory and is gone after the
 * answer.
 *
 * @success 200 - { status: "filed" | "duplicate" | "pending", name, folder } or { status: "read_again", problems }; in a
 *   dry run { status: "noted" } instead of the first; { status: "stop", message } if one has started since, or
 *   if too many statements didn't fit today
 * @error 401 - the ticket is missing, wrong, used or expired
 */
export async function POST(request: Request) {
  const ticket = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const waiting = process.env.IMPORT_KEY_HASH && ticket ? await takeUpload(ticket) : null;
  if (!waiting) {
    return reply({ error: "The ticket is wrong, used or expired. Submit the reading again." }, 401);
  }
  const { statements: read, dryRunId } = waiting;
  const file = fileOf(read);
  if (dryRunId !== ((await currentDryRun())?.id ?? null)) {
    return reply(STOPPED);
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  // Before reading: pdf.js takes the memory over.
  const fingerprint = createHash("sha256").update(bytes).digest("hex");
  const pdf = await readPdf(bytes);
  if ("problem" in pdf) {
    return reply(
      dryRunId
        ? await noteOutcome(dryRunId, file, { kind: "aside", reason: pdf.problem, title: null, fingerprint })
        : await setAside(file, pdf.problem, fingerprint),
    );
  }

  const answerAgain = async (problems: string[]) => {
    if (dryRunId) {
      await noteProblems(dryRunId, file, problems);
    }
    return reply({ status: "read_again", problems });
  };
  const trades = read.find((each) => each.kind === "trades");
  if (trades) {
    const problems = notPrintedOf(trades, pdf.text);
    if (problems.length > 0) {
      return answerAgain(problems);
    }
    const doubts = doubtsAboutTrades(trades, pdf.text);
    return reply(
      dryRunId
        ? await noteOutcome(dryRunId, file, tradesOutcomeOf(trades, doubts, fingerprint))
        : await importTrades(trades, doubts, fingerprint),
    );
  }

  const statements = read.filter((each) => each.kind !== "trades");
  const ofEach = statements.flatMap((statement, i) => {
    const which = statements.length > 1 ? `${statement.kind === "loan" ? "Loan" : "Account"} ${i + 1}: ` : "";
    return notPrintedIn(statement, pdf.text).map((problem) => `${which}${problem}`);
  });
  const problems = ofEach.length > 0 ? ofEach : notPrintedTogether(statements, pdf.text);
  if (problems.length > 0) {
    return answerAgain(problems);
  }
  const parts = statements.map((statement) => ({ statement, doubts: doubtsAbout(statement, pdf.text, statements) }));
  return reply(
    dryRunId
      ? await noteOutcome(dryRunId, file, outcomeOf(parts, fingerprint))
      : ((await importStatements(parts, fingerprint)) ?? TOO_MANY_MISFITS),
  );
}

/** What is in a reading of trades but not in its document. */
function notPrintedOf({ printed, numbers, lastDigits, references }: PreparedTrades, text: string): string[] {
  const missing = countNotPrinted(printed, text) + references.filter((mark) => !printsReference(mark, text)).length;
  const isNumberPrinted =
    lastDigits === null
      ? numbers.every(({ mark, currency }) => isPrinted(mark, currency, text))
      : printsLastDigits(lastDigits, text);
  return [
    ...(missing > 0
      ? [
          `${missing} of the figures, ISINs and order numbers aren't printed in the document, or not as often as in the reading.`,
        ]
      : []),
    ...(isNumberPrinted ? [] : ["The account number isn't printed in the document like this."]),
  ];
}

/** One question is enough: it asks to compare all figures with the file. */
function doubtsAboutTrades({ trades, isProven, isConverted }: PreparedTrades, text: string): FlagKind[] {
  if (!isProven || trades.some(({ day }) => !printsDay(day, text))) {
    return ["unproven"];
  }
  return isConverted ? ["converted"] : [];
}

/** What is in a reading but not in its document. */
function notPrintedIn(statement: PreparedStatement, text: string): string[] {
  const missing = countMissing(statement, text);
  const { kind, isByName, partName } = statement;
  const figures = kind === "movements" && statement.terms ? "amounts and rates" : WHAT_IS_PRINTED[kind];
  const ofNumber = partName ? "account number or the part's name" : "account number";
  return [
    ...(missing > 0
      ? [`${missing} of the ${figures} aren't printed in the document, or not as often as in the reading.`]
      : []),
    ...(isRecognizable(statement, text)
      ? []
      : [`The ${isByName ? "holder's name" : ofNumber} isn't printed in the document like this.`]),
  ];
}

const movementsIn = (statements: PreparedStatement[]) =>
  statements.flatMap((statement) => (statement.kind === "movements" ? [statement] : []));

/** The same amount in two accounts has to be printed for each, except money moved to or from a part of an account. */
function notPrintedTogether(statements: PreparedStatement[], text: string): string[] {
  const missing = countMissingAmounts(withoutTransfersOfParts(movementsIn(statements)), text);
  return missing > 0
    ? [`${missing} of the amounts aren't printed as often as in the reading of all accounts together.`]
    : [];
}

const WHAT_IS_PRINTED = {
  movements: "amounts",
  holdings: "figures, ISINs and account numbers",
  value: "figures",
  loan: "figures, shares, borrowers and SARON",
};

const inOneLine = (text: string) => text.toLowerCase().replace(/\s+/g, " ");

/** Whether the document prints what its account is recognized by. */
function isRecognizable(statement: PreparedStatement, text: string): boolean {
  const { numbers, currency, lastDigits, isByName, printedName, partName = null } = statement;
  if (isByName) {
    return printsName(printedName ?? "", text);
  }
  if (partName !== null && !inOneLine(text).includes(inOneLine(partName))) {
    return false;
  }
  return numbers.length > 0
    ? numbers.every((number) => isPrinted(number, currency, text, partName))
    : printsLastDigits(lastDigits, text);
}

/** How many of the reading's figures the document doesn't contain, or not as often. */
const countMissing = (statement: PreparedStatement, text: string) =>
  countMissingIn(statement, text) +
  countMissingFigures(
    statement.expectedPensions.flatMap(({ ageMonths, rate, pension, capital }) => [
      String(Math.floor(ageMonths / 12)),
      rate,
      pension,
      capital,
    ]),
    text,
  );

function countMissingIn(statement: PreparedStatement, text: string): number {
  if (statement.kind === "value") {
    return countMissingFigures(statement.figures, text);
  }
  if (statement.kind === "holdings") {
    const { numbers, ...printed } = statement.printed;
    return (
      countNotPrinted(printed, text) + numbers.filter(({ mark, currency }) => !isPrinted(mark, currency, text)).length
    );
  }
  if (statement.kind === "loan") {
    const names = statement.borrowers.map(({ name }) => name);
    const isSaronMissing = statement.terms.rateKind === "saron" && !/saron/i.test(text);
    return countNotPrintedOf(statement.printed, names, text) + (isSaronMissing ? 1 : 0);
  }
  return countMissingAmounts([statement], text) + countMissingFigures([statement.terms?.rate ?? null], text);
}

function countMissingAmounts(accounts: Parameters<typeof amountsToFind>, text: string): number {
  const printed = amountsIn(text);
  return [...amountsToFind(...accounts)].filter(([amount, times]) => (printed.get(amount) ?? 0) < times).length;
}

/** What the document leaves open. The figures count, but somebody is asked. `all`: with the document's other accounts. */
function doubtsAbout(statement: PreparedStatement, text: string, all: PreparedStatement[]): FlagKind[] {
  if (statement.kind === "value") {
    return ["unproven"];
  }
  if (statement.kind === "loan") {
    return statement.isProven && statement.printed.days.every((day) => printsDay(day, text)) ? [] : ["unproven"];
  }
  if (statement.kind === "holdings") {
    const isProven = statement.isProven && printsDay(statement.lastDay, text);
    return [...(isProven ? [] : (["unproven"] as const)), ...(statement.isConverted ? (["converted"] as const) : [])];
  }
  const balances = { opening: toCents(statement.opening), closing: toCents(statement.closing) };
  const others = movementsIn(all).filter((other) => other !== statement);
  // The document can add up the balances of its accounts.
  const totalOf = (balance: "opening" | "closing") =>
    movementsIn(all).reduce((total, each) => total + toCents(each[balance]), BigInt(0));
  const ofOthers = [...amountsToFind(...others).keys(), totalOf("opening"), totalOf("closing")];
  // Then nothing shows that all payments were read.
  const isOpen = statement.isOpeningPrinted === false && statement.payments.length > 0;
  const until = statement.terms?.fixedUntil ?? null;
  const isProven =
    !isOpen &&
    (until === null || printsDay(until, text)) &&
    isFullyPrinted({ ...statement, ...balances }, text, amountsIn(text), ofOthers);
  return isProven ? [] : ["unproven"];
}
