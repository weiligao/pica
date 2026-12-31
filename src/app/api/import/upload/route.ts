import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { amountsIn } from "@/lib/import/amounts";
import { PENDING_FOLDER } from "@/lib/import/statement";
import { readPdf } from "@/server/import/pdf";
import { openTicket } from "@/server/import/ticket";

export const maxDuration = 60;

const PENDING_REASONS = {
  locked: "The file is protected by a password.",
  scan: "The file has no text, probably a scan.",
  unreadable: "The file can't be opened as a PDF.",
};

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/import/upload: compares a document with its reading. The ticket from `submit_reading` comes in a header,
 * because addresses end up in the hosting's logs. The document stays in memory and is gone after the answer.
 *
 * @success 200 - { status: "accepted", name, folder, sha256 }, { status: "pending", folder, reason } or
 *   { status: "read_again", problems }
 * @error 401 - the ticket is missing, wrong or expired
 */
export async function POST(request: Request) {
  const ticket = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const expected = process.env.IMPORT_KEY_HASH && ticket ? openTicket(ticket) : null;
  if (!expected) {
    return reply({ error: "The ticket is wrong or expired. Submit the reading again." }, 401);
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  // Before reading: pdf.js takes the memory over.
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const pdf = await readPdf(bytes);
  if ("problem" in pdf) {
    return reply({ status: "pending", folder: PENDING_FOLDER, reason: PENDING_REASONS[pdf.problem] });
  }
  const printed = amountsIn(pdf.text);
  const missing = expected.amounts.filter((amount) => !printed.has(amount)).length;
  if (missing > 0) {
    return reply({ status: "read_again", problems: [`${missing} of the amounts aren't printed in the document.`] });
  }
  return reply({ status: "accepted", name: expected.name, folder: expected.folder, sha256 });
}
