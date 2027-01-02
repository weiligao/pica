import { NextResponse } from "next/server";
import { importDocument } from "@/server/import/compare";
import { currentDryRun, STOPPED } from "@/server/import/dry-run";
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
  const { statements: read, dryRunId } = waiting;
  if (dryRunId !== ((await currentDryRun())?.id ?? null)) {
    return reply(STOPPED);
  }
  return reply(await importDocument(read, dryRunId, new Uint8Array(await request.arrayBuffer())));
}
