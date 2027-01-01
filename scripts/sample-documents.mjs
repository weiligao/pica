// Made-up statements for trying the import, good ones and each kind that isn't.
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

/** Made up: no real IBAN has these check digits. */
export const SAMPLE_NUMBER = "CH00 0000 0000 0000 0123 4";

const NOVEMBER = {
  number: SAMPLE_NUMBER,
  period: "2026-11-01 to 2026-11-30",
  opening: "1'000.00",
  payments: [
    ["2026-11-05", "Salary Example Ltd", "5'250.50"],
    ["2026-11-12", "Rent Sample Street", "-1'800.00"],
    ["2026-11-20", "Corner Shop", "-45.60"],
  ],
  closing: "4'404.90",
};
const DECEMBER = {
  ...NOVEMBER,
  period: "2026-12-01 to 2026-12-31",
  opening: "4'404.90",
  payments: [["2026-12-12", "Rent Sample Street", "-1'800.00"]],
  closing: "2'604.90",
};

/** A card's bill. Its total is rounded to 5 centimes, and the one before rounding is printed above it. */
export const ROUNDED_BILL = {
  number: "XXXX 1234",
  opening: "0.00",
  payments: [
    ["2026-11-05", "Corner Shop", "-45.60"],
    ["2026-11-20", "Online Shop", "-77.87"],
  ],
  beforeRounding: "-123.47",
  closing: "-123.45",
};

/** A made-up statement for November 2026, or with other values. */
export function statement(values = {}, options = {}) {
  const { number, period, opening, payments, beforeRounding, closing } = { ...NOVEMBER, ...values };
  const row = (text, amount) => [
    [50, text],
    [450, amount],
  ];
  return pdf(
    [
      [[50, "Musterbank"]],
      [[50, "Made-up statement for testing"]],
      [[50, `Private account ${number}, CHF, Anna Muster`]],
      [[50, period]],
      [],
      row("Opening balance", opening),
      ...payments.map(([date, text, amount]) => [
        [50, date],
        [150, text],
        [450, amount],
      ]),
      ...(beforeRounding ? [row("Total before rounding", beforeRounding)] : []),
      row("Closing balance", closing),
    ],
    options,
  );
}

export const DOCUMENTS = {
  "good.pdf": statement(),
  "copy-of-good.pdf": statement(),
  "december.pdf": statement(DECEMBER),
  "card-rounded.pdf": statement(ROUNDED_BILL),
  // Adds up by itself, but its closing balance isn't November's opening balance.
  "october-does-not-continue.pdf": statement({
    period: "2026-10-01 to 2026-10-31",
    opening: "2'700.00",
    payments: [["2026-10-12", "Rent Sample Street", "-1'800.00"]],
    closing: "900.00",
  }),
  "does-not-add-up.pdf": statement({ closing: "4'904.90" }),
  "scan.pdf": pdf([]),
  "locked.pdf": statement({}, { isLocked: true }),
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
