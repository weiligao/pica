import "server-only";
import { join } from "node:path";
import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { TextContent, TextItem } from "pdfjs-dist/types/src/display/api";

/** Traced into the function by `next.config.ts`. */
const PDFJS = join(process.cwd(), "node_modules/pdfjs-dist");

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

type PdfText = { text: string } | { problem: "locked" | "unreadable" | "scan" };

/** The text of a PDF, only in memory. */
export async function readPdf(bytes: Uint8Array): Promise<PdfText> {
  const task = getDocument({
    data: bytes,
    // Its warnings can quote the document, and nothing of it may reach the logs.
    verbosity: VerbosityLevel.ERRORS,
    cMapUrl: join(PDFJS, "cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: join(PDFJS, "standard_fonts/"),
  });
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
