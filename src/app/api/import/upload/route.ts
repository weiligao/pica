import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { amountsIn, toCents } from "@/lib/import/amounts";
import type { FlagKind } from "@/lib/import/document";
import { countNotPrinted } from "@/lib/import/holdings";
import { countNotPrintedOf } from "@/lib/import/loan";
import { isFullyPrinted, printsDay, printsLastDigits } from "@/lib/import/proof";
import { amountsToFind } from "@/lib/import/statement";
import { countMissingFigures, printsName } from "@/lib/import/value";
import type { PreparedStatement } from "@/server/db/schema";
import { isPrinted } from "@/server/import/account-number";
import { currentDryRun, noteOutcome, noteProblems, outcomeOf, STOPPED } from "@/server/import/dry-run";
import { readPdf } from "@/server/import/pdf";
import { fileOf, importStatements, setAside, TOO_MANY_MISFITS } from "@/server/import/store";
import { takeUpload } from "@/server/import/uploads";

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
  const { statements, dryRunId } = waiting;
  const file = fileOf(statements);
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

  const problems = statements.flatMap((statement, i) =>
    notPrintedIn(statement, pdf.text).map((problem) => (statements.length > 1 ? `Loan ${i + 1}: ${problem}` : problem)),
  );
  if (problems.length > 0) {
    if (dryRunId) {
      await noteProblems(dryRunId, file, problems);
    }
    return reply({ status: "read_again", problems });
  }
  const parts = statements.map((statement) => ({ statement, doubts: doubtsAbout(statement, pdf.text) }));
  return reply(
    dryRunId
      ? await noteOutcome(dryRunId, file, outcomeOf(parts, fingerprint))
      : ((await importStatements(parts, fingerprint)) ?? TOO_MANY_MISFITS),
  );
}

/** What is in a reading but not in its document. */
function notPrintedIn(statement: PreparedStatement, text: string): string[] {
  const missing = countMissing(statement, text);
  const { kind, isByName } = statement;
  return [
    ...(missing > 0
      ? [
          `${missing} of the ${WHAT_IS_PRINTED[kind]} aren't printed in the document, or not as often as in the reading.`,
        ]
      : []),
    ...(isRecognizable(statement, text)
      ? []
      : [`The ${isByName ? "holder's name" : "account number"} isn't printed in the document like this.`]),
  ];
}

const WHAT_IS_PRINTED = {
  movements: "amounts",
  holdings: "figures, ISINs and account numbers",
  value: "figures",
  loan: "figures, shares, borrowers and SARON",
};

/** Whether the document prints what its account is recognized by. */
function isRecognizable(statement: PreparedStatement, text: string): boolean {
  const { numbers, currency, lastDigits, isByName, printedName } = statement;
  if (isByName) {
    return printsName(printedName ?? "", text);
  }
  return numbers.length > 0
    ? numbers.every((number) => isPrinted(number, currency, text))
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
  const printed = amountsIn(text);
  return [...amountsToFind(statement)].filter(([amount, times]) => (printed.get(amount) ?? 0) < times).length;
}

/** What the document leaves open. The figures count, but somebody is asked. */
function doubtsAbout(statement: PreparedStatement, text: string): FlagKind[] {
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
  return isFullyPrinted({ ...statement, ...balances }, text, amountsIn(text)) ? [] : ["unproven"];
}
