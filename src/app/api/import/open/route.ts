import { NextResponse } from "next/server";
import { currentDryRun, STOPPED } from "@/server/import/dry-run";
import { readPdf } from "@/server/import/pdf";
import { takeOpening } from "@/server/import/uploads";

export const maxDuration = 60;

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/import/open: opens a protected PDF with the passwords saved in Pica, and answers with its text for Claude to
 * read. Nothing is stored, and the document is gone after the answer. The ticket is from `open_protected`.
 *
 * @success 200 - { status: "opened", text }, or { status: "locked" | "scan" | "unreadable", message } if Pica can't read
 *   it; { status: "stop", message } if a dry run has started or ended since
 * @error 401 - the ticket is missing, wrong, used or expired
 */
export async function POST(request: Request) {
  const ticket = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const waiting = process.env.IMPORT_KEY_HASH && ticket ? await takeOpening(ticket) : null;
  if (!waiting) {
    return reply({ error: "The ticket is wrong, used or expired. Call open_protected again." }, 401);
  }
  if (waiting.dryRunId !== ((await currentDryRun())?.id ?? null)) {
    return reply(STOPPED);
  }
  const pdf = await readPdf(new Uint8Array(await request.arrayBuffer()));
  return reply(
    "problem" in pdf
      ? { status: pdf.problem, message: `Pica can't read it. Call set_aside with the reason "${pdf.problem}".` }
      : { status: "opened", text: pdf.text },
  );
}
