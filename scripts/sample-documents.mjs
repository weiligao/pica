// Made-up statements for trying the import, good ones and each kind that isn't.
// PDFs don't belong in the repo, so they are made when needed; the tests use the same ones.
// Usage: npm run sample-documents -- <folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const escape = (text) => text.replace(/[\\()]/g, "\\$&");

/** The cipher of the oldest protected PDFs, which Node doesn't have anymore. */
function rc4(key, bytes) {
  const box = Uint8Array.from({ length: 256 }, (_, i) => i);
  const swap = (a, b) => ([box[a], box[b]] = [box[b], box[a]]);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + box[i] + key[i % key.length]) % 256;
    swap(i, j);
  }
  let i = 0;
  let j = 0;
  return Buffer.from(bytes).map((byte) => {
    i = (i + 1) % 256;
    j = (j + box[i]) % 256;
    swap(i, j);
    return byte ^ box[(box[i] + box[j]) % 256];
  });
}

/** Of every protected document here. */
export const SAMPLE_PASSWORD = "muster-passwort";

/**
 * What the simplest protection of a PDF (PDF 1.7, 7.6.3) makes of this password, worked out once, for a file ID of zeros
 * and the content as object 4. Another password needs other values.
 */
const PROTECTION = {
  contentKey: Buffer.from("95872cf4882e13bd09c3", "hex"),
  dictionary:
    "<< /Filter /Standard /V 1 /R 2 /P -4 /O <b98cb3c0d7da33866dd511ac2c9881eaa5c739a81088e66792d0d095e69e3207> /U <b5078c5af237ef587a31778313127473db158591f628f65ca3f66878b75e17c1> >>",
};

/** A one-page PDF, protected with `SAMPLE_PASSWORD` if it is locked. Each line is a list of [x, text]. */
export function pdf(lines, { isLocked = false } = {}) {
  const plain = lines
    .flatMap((line, i) => line.map(([x, text]) => `BT /F1 10 Tf ${x} ${780 - i * 16} Td (${escape(text)}) Tj ET`))
    .join("\n");
  const content = isLocked ? rc4(PROTECTION.contentKey, Buffer.from(plain, "latin1")).toString("latin1") : plain;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ...(isLocked ? [PROTECTION.dictionary] : []),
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
  title: "Private account",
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
  title: "Credit card bill",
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
  const { title, number, period, opening, payments, beforeRounding, cardTotal, closing } = { ...NOVEMBER, ...values };
  const row = (text, amount) => [
    [50, text],
    [450, amount],
  ];
  return pdf(
    [
      [[50, "Musterbank"]],
      [[50, "Made-up statement for testing"]],
      [[50, `${title} ${number}, CHF, Anna Muster`]],
      [[50, period]],
      [],
      row("Opening balance", opening),
      ...payments.map(([date, text, amount]) => [
        [50, date],
        [150, text],
        [450, amount],
      ]),
      ...(beforeRounding ? [row("Total before rounding", beforeRounding)] : []),
      ...(cardTotal ? [row("Card total", cardTotal)] : []),
      row("Closing balance", closing),
    ],
    options,
  );
}

/** One document with two accounts and a savings pot, which has no number of its own. Money moves between them. */
export const SEVERAL_ACCOUNTS = [
  {
    ...{ title: `Private account ${SAMPLE_NUMBER}`, opening: "1'000.00", closing: "5'550.50" },
    payments: [
      ["2026-11-05", "Salary Example Ltd", "5'250.50"],
      ["2026-11-10", "To savings", "-500.00"],
      ["2026-11-15", "To Holidays", "-200.00"],
    ],
  },
  {
    ...{ title: "Savings account CH00 0000 0000 0000 0567 1", opening: "10'000.00", closing: "10'500.00" },
    payments: [["2026-11-10", "From private account", "500.00"]],
  },
  {
    ...{ title: "Savings pot Holidays", opening: "0.00", closing: "200.00" },
    payments: [["2026-11-15", "From private account", "200.00"]],
  },
];

export const severalAccounts = (accounts = SEVERAL_ACCOUNTS, period = "2026-11-01 to 2026-11-30") =>
  pdf([
    [[50, "Musterbank"]],
    [[50, "Made-up statement for testing"]],
    [[50, `CHF, Anna Muster, ${period}`]],
    ...accounts.flatMap(({ title, opening, payments, closing }) => [
      [],
      [[50, title]],
      ...[["", "Opening balance", opening], ...payments, ["", "Closing balance", closing]].map((row) =>
        row.map((text, i) => [[50, 150, 450][i], text]),
      ),
    ]),
  ]);

/** A depot with one of everything that is proven differently: shares, another currency, a bond, and cash. */
const DEPOT = {
  title: "Depot",
  number: "CH00 0000 0000 0000 0777 7",
  day: "2026-11-30",
  positions: [
    ["Musterfonds Welt", "CH0000000015", "120", "CHF 101.20", "", "12'144.00"],
    ["Sample ETF America", "IE00SAMPLE04", "15.5", "USD 80.00", "0.76", "942.40"],
    ["1.5% Musterstadt 2031", "CH0000000023", "5'000", "98.50%", "12.50", "4'925.00"],
    ["Cash USD", "", "626.45", "", "0.76", "476.10"],
  ],
  total: "18'500.00",
};

/** A Säule 3a in funds. */
export const PILLAR_3A = {
  title: "Säule 3a",
  number: "CH00 0000 0000 0000 0666 6",
  day: "2026-11-30",
  positions: [
    ["Beispielfonds Aktien", "CH0000000031", "45.123", "CHF 200.50", "", "9'047.16"],
    ["Beispielfonds Immobilien", "CH0000000049", "10.500", "CHF 100.10", "", "1'051.05"],
    ["Cash", "", "1.79", "", "", "1.79"],
  ],
  total: "10'100.00",
};

/** A made-up depot statement, or with other values. Columns: name, ISIN, units, price, rate or interest, value. */
export function depot(values = {}) {
  const { title, number, day, positions, total } = { ...DEPOT, ...values };
  return pdf([
    [[50, "Musterbank"]],
    [[50, "Made-up statement for testing"]],
    [[50, `${title} ${number}, CHF, Anna Muster`]],
    [[50, `Holdings on ${day}`]],
    [],
    ...positions.map((columns) => columns.map((text, i) => [[50, 180, 280, 340, 410, 470][i], text])),
    [
      [50, "Total"],
      [470, total],
    ],
  ]);
}

/** What a pension fund from work, a life insurance or a Riester contract says once a year. */
const CERTIFICATE = {
  sender: "Musterkasse",
  title: "Vorsorgeausweis",
  owner: "Member 123.4567, CHF, Anna Muster",
  day: "01.01.2027",
  rows: [
    ["Austrittsleistung", "85'000.00"],
    ["Contributions in 2026", "9'600.00"],
    ["Interest in 2026", "1'050.00"],
    ["Pension a year at 63, or capital", "22'800", "430'000"],
    ["Pension a year at 65, or capital", "25'200", "465'000"],
    ["Interest assumed", "1.25 %"],
  ],
};
export const LIFE_INSURANCE = {
  sender: "Beispielversicherung",
  title: "Lebensversicherung",
  owner: "Policy 80.808.080, CHF, Beat Muster",
  day: "31.12.2026",
  rows: [
    ["Insured sum", "50'000"],
    ["Rückkaufswert", "12'300"],
    ["Surplus", "200"],
    ["Premium in 2026", "1'200"],
    ["Guaranteed at 65", "38'500"],
    ["Cautious, 1 % a year", "41'000"],
    ["Medium, 2 % a year", "46'500"],
    ["Optimistic, 3.50 % a year", "56'000"],
  ],
};
export const RIESTER = {
  sender: "Beispielbank",
  title: "Riester-Vertrag",
  owner: "Contract 77 1234 5678, EUR, Anna Muster",
  day: "31.12.2026",
  rows: [
    ["Gebildetes Kapital", "20.500,00"],
    ["Contributions in 2026", "1.925,00"],
    ["Allowances in 2026", "175,00"],
    ["Returns in 2026", "-310,45"],
    ["Expected capital at 67", "41.000,00"],
  ],
};

/** An interest notice. 90 days at 1.25% a year of 360 days. */
export const MORTGAGE = {
  sender: "Musterbank",
  title: "Hypothek",
  owner: "Loan CH00 0000 0000 0000 0999 1, CHF, Anna Muster 1/2, Beat Muster 1/2",
  day: "10.12.2026",
  rows: [
    ["Debt", "500'000.00"],
    ["Interest 01.10.2026 to 31.12.2026, 1.25 %, 90 days", "1'562.50"],
    ["Repayment", "2'500.00"],
    ["Amount due on 31.12.2026", "4'062.50"],
    ["Rate fixed until 31.03.2030"],
  ],
};

export const SARON_MORTGAGE = {
  ...MORTGAGE,
  title: "SARON mortgage",
  owner: "Loan CH00 0000 0000 0000 0999 4, CHF, Anna Muster",
  rows: [
    ["Debt", "300'000.00"],
    ["Interest 01.10.2026 to 31.12.2026, 0.95 %, 92 days", "728.35"],
    ["Average SARON 0.10 %, margin 0.85 %"],
    ["Amount due on 31.12.2026", "728.35"],
  ],
};

/** One document with two mortgages. The amount due is printed only for both. */
export const TWO_MORTGAGES = {
  ...MORTGAGE,
  title: "Mortgages",
  owner: "Anna Muster",
  rows: [
    ["Loan CH00 0000 0000 0000 0999 1, CHF"],
    ["Debt, fixed until 31.03.2030", "500'000.00"],
    ["Interest 01.10.2026 to 31.12.2026, 1.25 %, 90 days", "1'562.50"],
    ["Repayment", "2'500.00"],
    ["Loan CH00 0000 0000 0000 0999 4, CHF"],
    ["Debt, SARON 0.10 %, margin 0.85 %", "300'000.00"],
    ["Interest 01.10.2026 to 31.12.2026, 0.95 %, 92 days", "728.35"],
    ["Total debt", "800'000.00"],
    ["Total due on 31.12.2026", "4'790.85"],
  ],
};

/** A made-up certificate, or with other values. */
export function certificate(values = {}) {
  const { sender, title, owner, day, rows } = { ...CERTIFICATE, ...values };
  return pdf([
    [[50, sender]],
    [[50, "Made-up certificate for testing"]],
    [[50, `${title}, ${owner}`]],
    [[50, `As of ${day}`]],
    [],
    ...rows.map((columns) => columns.map((text, i) => [[50, 330, 450][i], text])),
  ]);
}

/** A purchase in dollars, paid in francs. */
export const PURCHASE = {
  sender: "Musterbank",
  title: "Purchase",
  owner: "Depot CH00 0000 0000 0000 0777 7, Anna Muster",
  day: "15.12.2026",
  rows: [
    ["Sample ETF America, IE00SAMPLE04"],
    ["10 units at USD 82.50", "USD 825.00"],
    ["Exchange rate USD/CHF", "0.80"],
    ["Commission", "CHF 20.00"],
    ["Stamp duty", "CHF 1.00"],
    ["Amount", "CHF 681.00"],
    ["Order 55-1234"],
  ],
};
export const DIVIDEND = {
  ...PURCHASE,
  title: "Dividend",
  day: "10.12.2026",
  rows: [
    ["Musterfonds Welt, CH0000000015"],
    ["120 units at CHF 1.60", "CHF 192.00"],
    ["Verrechnungssteuer 35 %", "CHF 67.20"],
    ["Amount", "CHF 124.80"],
  ],
};

export const DOCUMENTS = {
  "good.pdf": statement(),
  "copy-of-good.pdf": statement(),
  "december.pdf": statement(DECEMBER),
  "card-rounded.pdf": statement(ROUNDED_BILL),
  "several-accounts.pdf": severalAccounts(),
  "depot.pdf": depot(),
  "pillar-3a.pdf": depot(PILLAR_3A),
  "pension-fund.pdf": certificate(),
  "life-insurance.pdf": certificate(LIFE_INSURANCE),
  "riester.pdf": certificate(RIESTER),
  "mortgage.pdf": certificate(MORTGAGE),
  "mortgage-saron.pdf": certificate(SARON_MORTGAGE),
  "two-mortgages.pdf": certificate(TWO_MORTGAGES),
  "purchase.pdf": certificate(PURCHASE),
  "dividend.pdf": certificate(DIVIDEND),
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
  process.stdout.write(
    `Wrote ${Object.keys(DOCUMENTS).length} made-up documents to ${folder}. The password of locked.pdf is "${SAMPLE_PASSWORD}"\n`,
  );
}
