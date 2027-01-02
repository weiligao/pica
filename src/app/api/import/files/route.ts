import { NextResponse } from "next/server";
import { isUnderImportLimit } from "@/server/auth/rate-limit";
import { importDocument } from "@/server/import/compare";
import { currentDryRun, STOPPED } from "@/server/import/dry-run";
import { admitFile } from "@/server/import/readings";
import { findTicketForSeveral } from "@/server/import/uploads";

export const maxDuration = 60;

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/import/files: takes a reading and its document together and imports them, like a `submit_` tool and
 * /api/import/upload. The ticket from `send_files` is good for several. Nothing waits in between.
 *
 * @body form data - `reading`: JSON as for the tool named in its `tool`; `pdf`: the original
 * @success 200 - as /api/import/upload
 * @error 400 - a part is missing
 * @error 401 - the ticket is missing, wrong or expired
 */
export async function POST(request: Request) {
  const ticket = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const found = process.env.IMPORT_KEY_HASH && ticket ? await findTicketForSeveral(ticket) : null;
  if (!found) {
    return reply({ error: "The ticket is wrong or expired. Call send_files again." }, 401);
  }
  const { dryRunId } = found;
  if (dryRunId !== ((await currentDryRun())?.id ?? null)) {
    return reply(STOPPED);
  }
  if (!(await isUnderImportLimit(dryRunId !== null))) {
    return reply({ status: "stop", message: "Too many requests today. Report this." });
  }
  const form = await request.formData().catch(() => null);
  const [reading, pdf] = [form?.get("reading"), form?.get("pdf")];
  if (!reading || !(pdf instanceof File)) {
    return reply({ error: 'Send form data with "reading" and "pdf".' }, 400);
  }
  const admitted = await admitFile(typeof reading === "string" ? reading : await reading.text(), dryRunId);
  return reply(
    "answer" in admitted
      ? admitted.answer
      : await importDocument(admitted.read, dryRunId, new Uint8Array(await pdf.arrayBuffer())),
  );
}
