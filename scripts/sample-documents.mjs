// Made-up statements for trying the import: one good, one that doesn't add up, a scan, a locked and a broken file.
// PDFs don't belong in the repo, so they are made when needed; the tests use the same ones.
// Usage: npm run sample-documents -- <folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const escape = (text) => text.replace(/[\\()]/g, "\\$&");

/** A one-page PDF. Each line is a list of [x, text]. */
export function pdf(lines, { isLocked = false } = {}) {
  const content = lines
    .flatMap((line, i) => line.map(([x, text]) => `BT /F1 10 Tf ${x} ${780 - i * 16} Td (${escape(text)}) Tj ET`))
    .join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    // No password fits these values, which is all a test needs.
    `<< /Filter /Standard /V 1 /R 2 /P -4 /O <${"ab".repeat(32)}> /U <${"cd".repeat(32)}> >>`,
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const id = "00".repeat(16);
  const encrypt = isLocked ? ` /Encrypt 6 0 R /ID [<${id}> <${id}>]` : "";
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${encrypt} >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(file, "latin1");
}

const statement = (closing) => [
  [[50, "Musterbank"]],
  [[50, "Made-up statement for testing"]],
  [[50, "Account ending in 1234, CHF"]],
  [[50, "November 1 to November 30, 2026"]],
  [],
  [
    [50, "Opening balance"],
    [450, "1'000.00"],
  ],
  [
    [50, "2026-11-05"],
    [150, "Salary Example Ltd"],
    [450, "5'250.50"],
  ],
  [
    [50, "2026-11-12"],
    [150, "Rent Sample Street"],
    [450, "-1'800.00"],
  ],
  [
    [50, "2026-11-20"],
    [150, "Corner Shop"],
    [450, "-45.60"],
  ],
  [
    [50, "Closing balance"],
    [450, closing],
  ],
];

export const DOCUMENTS = {
  "good.pdf": pdf(statement("4'404.90")),
  "does-not-add-up.pdf": pdf(statement("4'904.90")),
  "scan.pdf": pdf([]),
  "locked.pdf": pdf(statement("4'404.90"), { isLocked: true }),
  "broken.pdf": Buffer.from("This is not a PDF."),
};

// Not import.meta: Playwright loads this file as CommonJS.
if (process.argv[1]?.endsWith("sample-documents.mjs")) {
  const folder = process.argv[2];
  if (!folder) {
    process.stderr.write("Usage: npm run sample-documents -- <folder>\n");
    process.exit(1);
  }
  mkdirSync(folder, { recursive: true });
  for (const [name, bytes] of Object.entries(DOCUMENTS)) {
    // "wx": never over a file that is already there.
    writeFileSync(join(folder, name), bytes, { flag: "wx" });
  }
  process.stdout.write(`Wrote ${Object.keys(DOCUMENTS).length} made-up documents to ${folder}\n`);
}
