import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { isUnderImportLimit } from "@/server/auth/rate-limit";
import { currentDryRun, STOPPED } from "@/server/import/dry-run";
import { documentWithoutNumbers, keepNumbers } from "@/server/import/payment-numbers";
import { readPdf } from "@/server/import/pdf";
import { asOwner, importing } from "@/server/import/store";
import { findTicketForSeveral } from "@/server/import/uploads";

export const maxDuration = 60;

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/import/numbers: takes the original of a statement imported before Pica kept hashes of its payments' numbers,
 * and adds them. Nothing else changes. The ticket from `send_again` is good for several.
 *
 * @success 200 - { status: "done" }, also if there is nothing to add; { status: "locked" | "scan" | "unreadable" } if
 *   Pica can't read it; { status: "stop", message } in a dry run or after too many requests
 * @error 401 - the ticket is missing, wrong or expired
 */
export async function POST(request: Request) {
  const ticket = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const found = process.env.IMPORT_KEY_HASH && ticket ? await findTicketForSeveral(ticket) : null;
  if (!found) {
    return reply({ error: "The ticket is wrong or expired. Call send_again again." }, 401);
  }
  if (found.dryRunId || (await currentDryRun())) {
    return reply(STOPPED);
  }
  if (!(await isUnderImportLimit(false))) {
    return reply({ status: "stop", message: "Too many requests today. Report this." });
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  const fingerprint = createHash("sha256").update(bytes).digest("hex");
  if (!(await asOwner(null, (db) => documentWithoutNumbers(db, fingerprint)))) {
    return reply({ status: "done" });
  }
  const pdf = await readPdf(bytes);
  if ("problem" in pdf) {
    return reply({ status: pdf.problem });
  }
  await importing(async (db) => {
    // Again, as it can have been taken back in between.
    const documentId = await documentWithoutNumbers(db, fingerprint);
    if (documentId) {
      await keepNumbers(db, documentId, pdf.text);
    }
  });
  return reply({ status: "done" });
}
