// Reads its standard input, a line with the passwords to try as JSON and then the PDF, and writes `PdfText` as JSON. A program of its own, started by `pdf.ts` without
// access to keys, files or the network. Node runs it as it is, so it can only import types and installed packages.
import { buffer } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import type { TextContent, TextItem } from "pdfjs-dist/types/src/display/api";
import type { PdfText } from "./pdf";

// The output is only for the result, and nothing of a document may reach the logs.
const silent = () => {};
Object.assign(console, { log: silent, info: silent, warn: silent, error: silent });
const { getDocument, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");

const PDFJS = fileURLToPath(new URL("../../", import.meta.resolve("pdfjs-dist/legacy/build/pdf.mjs")));

/** Pieces of text this close (in points) are on one line, or in one word. */
const SAME_LINE = 3;
const SAME_WORD = 1.5;

/** Lines are rebuilt from the position of each piece: a PDF doesn't keep the order it is read in. */
function linesOf(items: TextItem[]): string {
  const pieces = items
    .filter(({ str }) => str.trim())
    .map(({ str, transform, width }) => ({ text: str, x: Number(transform[4]), y: Number(transform[5]), width }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: { y: number; pieces: typeof pieces }[] = [];
  for (const piece of pieces) {
    const line = lines.at(-1);
    if (line && line.y - piece.y <= SAME_LINE) {
      line.pieces.push(piece);
    } else {
      lines.push({ y: piece.y, pieces: [piece] });
    }
  }
  return lines
    .map((line) => {
      let text = "";
      let end = Infinity;
      for (const piece of line.pieces.sort((a, b) => a.x - b.x)) {
        text += (piece.x - end > SAME_WORD ? " " : "") + piece.text;
        end = piece.x + piece.width;
      }
      return text;
    })
    .join("\n");
}

/** Far more than a statement has. A small file can unpack to far more than the memory holds. */
const MAX_PAGES = 200;
const MAX_CHARACTERS = 1_000_000;

async function readPdf(bytes: Uint8Array, passwords: string[]): Promise<PdfText> {
  const task = getDocument({
    data: bytes,
    verbosity: VerbosityLevel.ERRORS,
    cMapUrl: `${PDFJS}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS}standard_fonts/`,
  });
  const untried = passwords.values();
  task.onPassword = (tryPassword: (password: string | Error) => void) => {
    const { value } = untried.next();
    tryPassword(value ?? new Error("No password fits"));
  };
  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PAGES) {
      return { problem: "unreadable" };
    }
    const pages = [];
    let characters = 0;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const items: TextItem[] = [];
      // In pieces, to keep no more than allowed. The page is read to its end, as pdf.js can't close a file before that.
      for (const reader = page.streamTextContent().getReader(); ;) {
        const { done, value } = (await reader.read()) as ReadableStreamReadResult<TextContent>;
        if (done) {
          break;
        }
        for (const item of value.items) {
          if ("str" in item) {
            characters += item.str.length + 1;
            if (characters <= MAX_CHARACTERS) {
              items.push(item);
            }
          }
        }
      }
      if (characters > MAX_CHARACTERS) {
        return { problem: "unreadable" };
      }
      pages.push(linesOf(items));
      page.cleanup();
    }
    const text = pages.join("\n");
    return text.trim() ? { text } : { problem: "scan" };
  } catch (error) {
    return { problem: error instanceof Error && error.name === "PasswordException" ? "locked" : "unreadable" };
  } finally {
    await task.destroy();
  }
}

const input = await buffer(process.stdin);
const end = input.indexOf("\n");
const passwords = JSON.parse(input.toString("utf8", 0, end)) as string[];
// From here on, what goes wrong is the document's fault.
process.stdout.write("ready\n");
process.stdout.write(JSON.stringify(await readPdf(new Uint8Array(input.subarray(end + 1)), passwords)));
