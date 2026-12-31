import { describe, expect, it } from "vitest";
import { DOCUMENTS, pdf } from "../../../scripts/sample-documents.mjs";
import { readPdf } from "./pdf";

const read = (file: Buffer) => readPdf(new Uint8Array(file));

describe("readPdf", () => {
  it("puts the pieces of a line together from left to right, and lines from top to bottom", async () => {
    const file = pdf([
      [
        [300, "1'234.50"],
        [50, "Corner Shop"],
      ],
      [[50, "Total (all)"]],
    ]);
    expect(await read(file)).toEqual({ text: "Corner Shop 1'234.50\nTotal (all)" });
  });

  it.each([
    ["scan.pdf", "scan"],
    ["locked.pdf", "locked"],
    ["broken.pdf", "unreadable"],
  ] as const)("says why it can't read %s", async (name, problem) => {
    expect(await read(DOCUMENTS[name])).toEqual({ problem });
  });
});
