import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { amountsIn, toCents } from "@/lib/import/amounts";
import { isFullyPrinted, printsLastDigits } from "@/lib/import/proof";
import { amountsToFind } from "@/lib/import/statement";
import { isPrinted } from "@/server/import/account-number";
import { readPdf } from "@/server/import/pdf";
import { importStatement, setAside } from "@/server/import/store";
import { takeUpload } from "@/server/import/uploads";

export const maxDuration = 60;

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/import/upload: compares a document with its reading and imports it. The ticket from `submit_reading` comes
 * in a header, because addresses end up in the hosting's logs. The document stays in memory and is gone after the
 * answer.
 *
 * @success 200 - { status: "filed" | "duplicate" | "pending", name, folder } or { status: "read_again", problems }
 * @error 401 - the ticket is missing, wrong, used or expired
 */
export async function POST(request: Request) {
  const ticket = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const statement = process.env.IMPORT_KEY_HASH && ticket ? await takeUpload(ticket) : null;
  if (!statement) {
    return reply({ error: "The ticket is wrong, used or expired. Submit the reading again." }, 401);
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  // Before reading: pdf.js takes the memory over.
  const fingerprint = createHash("sha256").update(bytes).digest("hex");
  const pdf = await readPdf(bytes);
  if ("problem" in pdf) {
    return reply(await setAside(statement.file, pdf.problem, fingerprint));
  }

  const printed = amountsIn(pdf.text);
  const missing = [...amountsToFind(statement)].filter(([amount, times]) => (printed.get(amount) ?? 0) < times).length;
  const { numbers, currency, lastDigits } = statement;
  const hasNumbers =
    numbers.length > 0
      ? numbers.every((number) => isPrinted(number, currency, pdf.text))
      : printsLastDigits(lastDigits, pdf.text);
  const problems = [
    ...(missing > 0
      ? [`${missing} of the amounts aren't printed in the document, or not as often as in the reading.`]
      : []),
    ...(hasNumbers ? [] : ["The account number isn't printed in the document like this."]),
  ];
  if (problems.length > 0) {
    return reply({ status: "read_again", problems });
  }
  const balances = { opening: toCents(statement.opening), closing: toCents(statement.closing) };
  const isProven = isFullyPrinted({ ...statement, ...balances }, pdf.text, printed);
  return reply(await importStatement(statement, fingerprint, isProven));
}
