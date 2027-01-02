import "server-only";
import { join } from "node:path";
import { z } from "zod";
import { runLockedIn } from "./locked-in";
import { readPdfPasswords } from "./pdf-passwords";

const pdfText = z.union([
  z.strictObject({ text: z.string() }),
  z.strictObject({ problem: z.enum(["locked", "unreadable", "scan"]) }),
]);
export type PdfText = z.infer<typeof pdfText>;

/** Traced into the function by `next.config.ts`. */
const READER = join(process.cwd(), "src/server/import/pdf-reader.mts");
const PDFJS = join(process.cwd(), "node_modules/pdfjs-dist/");

/**
 * The text of a PDF, only in memory. A protected one is opened with the passwords saved in Pica, each tried in a reader
 * of its own: a file made to take over the reader could put into its text what it got, but no more than one password.
 */
export async function readPdf(bytes: Uint8Array): Promise<PdfText> {
  const pdf = await open(bytes, null);
  if (!("problem" in pdf) || pdf.problem !== "locked") {
    return pdf;
  }
  for (const password of await readPdfPasswords()) {
    const unlocked = await open(bytes, password);
    if (!("problem" in unlocked) || unlocked.problem !== "locked") {
      return unlocked;
    }
  }
  return pdf;
}

/**
 * A file made to exploit a flaw in pdf.js would run its own code, so it is opened in a program that has nothing else
 * worth taking, and the answer is checked like any other input.
 */
async function open(bytes: Uint8Array, password: string | null): Promise<PdfText> {
  const input = Buffer.concat([Buffer.from(`${JSON.stringify(password)}\n`), bytes]);
  const output = await runLockedIn(READER, [PDFJS], input);
  if (!output.startsWith("ready\n")) {
    // Not the document's fault, so it isn't set aside.
    throw new Error("The PDF reader didn't start.");
  }
  try {
    return pdfText.parse(JSON.parse(output.slice("ready\n".length)));
  } catch {
    // It ran out of time or memory, or wrote something else. The error could quote the document.
    return { problem: "unreadable" };
  }
}
