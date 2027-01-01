import "server-only";
import { join } from "node:path";
import { z } from "zod";
import { runLockedIn } from "./locked-in";

const pdfText = z.union([
  z.strictObject({ text: z.string() }),
  z.strictObject({ problem: z.enum(["locked", "unreadable", "scan"]) }),
]);
export type PdfText = z.infer<typeof pdfText>;

/** Traced into the function by `next.config.ts`. */
const READER = join(process.cwd(), "src/server/import/pdf-reader.mts");
const PDFJS = join(process.cwd(), "node_modules/pdfjs-dist/");

/**
 * The text of a PDF, only in memory. A file made to exploit a flaw in pdf.js would run its own code, so it is opened in
 * a program that has nothing worth taking, and the answer is checked like any other input.
 */
export async function readPdf(bytes: Uint8Array): Promise<PdfText> {
  const output = await runLockedIn(READER, [PDFJS], bytes);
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
