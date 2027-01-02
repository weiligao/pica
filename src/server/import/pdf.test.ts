import { describe, expect, it, vi } from "vitest";
import { DOCUMENTS, pdf, SAMPLE_PASSWORD } from "../../../scripts/sample-documents.mjs";
import * as lockedIn from "./locked-in";
import { readPdf } from "./pdf";
import { readPdfPasswords } from "./pdf-passwords";

vi.mock("./pdf-passwords", () => ({ readPdfPasswords: vi.fn(() => Promise.resolve([])) }));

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

  it("stops reading one that unpacks to far more than a statement has", async () => {
    // All on top of each other, as pdf.js leaves out what is off the page.
    const line = Array.from({ length: 250 }, (): [number, string] => [50, "x".repeat(100)]);
    const lines = (count: number) => Array.from({ length: count }, () => line);
    expect(await read(pdf(lines(5)))).toHaveProperty("text");
    expect(await read(pdf(lines(45)))).toEqual({ problem: "unreadable" });
  });

  it.each([
    ["scan.pdf", "scan"],
    ["locked.pdf", "locked"],
    ["broken.pdf", "unreadable"],
  ] as const)("says why it can't read %s", async (name, problem) => {
    expect(await read(DOCUMENTS[name])).toEqual({ problem });
  });

  it("opens a protected one with whichever password fits", async () => {
    const run = vi.spyOn(lockedIn, "runLockedIn");
    vi.mocked(readPdfPasswords).mockResolvedValueOnce(["wrong", 'with "quotes"\nand lines', SAMPLE_PASSWORD]);
    expect(await read(DOCUMENTS["locked.pdf"])).toEqual(await read(DOCUMENTS["good.pdf"]));
    // No reader gets more than one, and none gets one without need.
    const inputs = run.mock.calls.map(([, , input]) => Buffer.from(input).includes(SAMPLE_PASSWORD));
    expect(inputs).toEqual([false, false, false, true, false]);
    vi.mocked(readPdfPasswords).mockResolvedValueOnce(["wrong", ""]);
    expect(await read(DOCUMENTS["locked.pdf"])).toEqual({ problem: "locked" });
  });

  it("gives a reader no more than one password", async () => {
    const run = vi.spyOn(lockedIn, "runLockedIn").mockResolvedValue('ready\n{"problem":"locked"}');
    vi.mocked(readPdfPasswords).mockResolvedValueOnce(["one", "two"]);
    expect(await read(DOCUMENTS["locked.pdf"])).toEqual({ problem: "locked" });
    const firstLines = run.mock.calls.map(([, , input]) => Buffer.from(input).toString("latin1").split("\n")[0]);
    expect(firstLines).toEqual(["null", '"one"', '"two"']);
    run.mockRestore();
  });

  it.each([
    ["nothing more", "ready\n"],
    ["something else", 'ready\n{"text":1}'],
  ])("calls a file unreadable if its reader writes %s", async (_, output) => {
    vi.spyOn(lockedIn, "runLockedIn").mockResolvedValueOnce(output);
    expect(await read(DOCUMENTS["good.pdf"])).toEqual({ problem: "unreadable" });
  });

  it("doesn't blame the file if the reader doesn't start", async () => {
    vi.spyOn(lockedIn, "runLockedIn").mockResolvedValueOnce("");
    await expect(read(DOCUMENTS["good.pdf"])).rejects.toThrow("didn't start");
  });
});
