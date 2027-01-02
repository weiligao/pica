/** Finds the numbers that say who a payment was with and what for, in the document and for each payment's stored text. */
import { plainNumber, shortenNumbers } from "./numbers";

/**
 * `account`: the other side's IBAN. `creditor`: who collects a direct debit. `mandate`: which permission it was for,
 * such as one of two contracts with the same company. `reference`: what the payer or the invoice gave along.
 */
export type PaymentNumberKind = "account" | "creditor" | "mandate" | "reference";
export interface PaymentNumber {
  kind: PaymentNumberKind;
  /** Without spaces, dots and hyphens, in capitals. */
  value: string;
}

/** How long an IBAN is, by country: with its check digits, that tells it from any other number. */
const IBAN_LENGTHS: Partial<Record<string, number>> = {
  ...{ AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27 },
  ...{ GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31 },
  ...{ NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27 },
};
/** The same for the SEPA creditor identifier, where known. */
const CREDITOR_LENGTHS: Partial<Record<string, number>> = {
  ...{ AT: 18, CH: 18, DE: 18, ES: 16, FR: 13, IE: 13, IT: 23, LU: 26, NL: 19 },
};

/** ISO 7064, as for IBANs: letters count as 10 to 35, the first four characters come last. */
function hasCheckDigits(value: string): boolean {
  const digits = (value.slice(4) + value.slice(0, 4)).replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0) === 1;
}

const CARRY = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
/** The check digit of a Swiss QR reference. */
function isQrReference(value: string): boolean {
  const carry = [...value.slice(0, -1)].reduce((rest, digit) => CARRY[(rest + Number(digit)) % 10] ?? 0, 0);
  return /[1-9]/.test(value) && (10 - carry) % 10 === Number(value.at(-1));
}

/** The business code after the check digits can change and isn't part of who it is. */
const withoutBusinessCode = (creditor: string) => creditor.slice(0, 4) + creditor.slice(7);

const oneLine = (text: string) => text.normalize("NFKC").replace(/\s+/g, " ").toUpperCase();

interface Found extends PaymentNumber {
  /** Where it starts. */
  index: number;
}

/** The numbers that start with a country, also if the document broke them over two lines. */
function withCountry(line: string): Found[] {
  return [...line.matchAll(/(?<![A-Z0-9])([A-Z]{2})\d{2}/g)].flatMap(({ index, 1: country = "" }): Found[] => {
    const take = (length = 1) =>
      new RegExp(`^[A-Z0-9](?: ?[A-Z0-9]){${length - 1}}(?![A-Z0-9])`).exec(line.slice(index, index + 80))?.[0] ?? "";
    const iban = plainNumber(take(IBAN_LENGTHS[country]));
    if (iban && hasCheckDigits(iban)) {
      return [{ kind: "account", value: iban, index }];
    }
    const creditor = withoutBusinessCode(plainNumber(take(CREDITOR_LENGTHS[country])));
    return creditor && hasCheckDigits(creditor) ? [{ kind: "creditor", value: creditor, index }] : [];
  });
}

const referencesIn = (line: string): Found[] =>
  [
    { pattern: /(?<!\d)(?:\d{27}|\d{2}(?: \d{5}){5})(?!\d)/g, isRight: isQrReference },
    { pattern: /(?<![A-Z0-9])RF\d{2}[A-Z0-9]{1,21}(?![A-Z0-9])/g, isRight: hasCheckDigits },
  ].flatMap(({ pattern, isRight }) =>
    [...line.matchAll(pattern)]
      .map(({ 0: printed, index }) => ({ kind: "reference" as const, value: plainNumber(printed), index }))
      .filter(({ value }) => isRight(value)),
  );

/** What banks write before each part of a SEPA payment's text. A line can break within one. */
const LABELS = ["EREF", "KREF", "MREF", "CRED", "DEBT", "COAM", "OAMT", "SVWZ", "ABWA", "ABWE", "ANAM", "IBAN", "BIC"];
const LABEL = new RegExp(`(?<![A-Z0-9])(${LABELS.map((label) => [...label].join(" ?")).join("|")}) ?[:+]`, "g");
const LABELED: Partial<Record<string, PaymentNumberKind>> = { MREF: "mandate", EREF: "reference", KREF: "reference" };
/** As long as SEPA allows. */
const MAX_LENGTH = 35;

interface Labeled {
  label: string;
  /** Up to the next label, or the end. */
  text: string;
  start: number;
  end: number;
}

function labeledIn(line: string): Labeled[] {
  const labels = [...line.matchAll(LABEL)];
  return labels.flatMap(({ index, 0: printed, 1: label = "" }, i) => {
    const start = index + printed.length;
    const end = labels[i + 1]?.index ?? line.length;
    return LABELED[plainNumber(label)] ? [{ label: plainNumber(label), text: line.slice(start, end), start, end }] : [];
  });
}

const squashed = (text: string) => text.replace(/ /g, "");
/**
 * As a stored text has it, whether or not Claude joined what the document broke over two lines. Shortening a text again
 * makes three dots of its "…".
 */
const short = (text: string) => squashed(shortenNumbers(text)).replace(/(?:…|\.{3})+/g, "…");

/** Everything a number with this label can be that the document prints, by how a stored text shortens it. */
function beginnings({ text }: Labeled): [short: string, value: string][] {
  const found = new Map<string, string>();
  let printed = "";
  for (const character of text.trim()) {
    printed += character;
    if (squashed(printed).length > MAX_LENGTH) {
      break;
    }
    if (character !== " ") {
      // Nothing says where the last one of a payment ends in the document: its stored text does.
      found.set(short(printed), squashed(printed)).set(short(squashed(printed)), squashed(printed));
    }
  }
  return [...found];
}

/** What a stored text can have left of it: its own last digits, or those of a number right after it, such as a count. */
function endsOf({ value, index }: Found, line: string): string[] {
  const [, withNext] = /…(\d{4})/.exec(shortenNumbers(line.slice(index, index + 80))) ?? [];
  return [...new Set([value.replace(/\D/g, "").slice(-4), withNext ?? ""])];
}

/** The only value of its kind among these, if all are the same. */
function only(found: Iterable<PaymentNumber>): PaymentNumber[] {
  const [first, ...others] = found;
  return first && others.every(({ kind, value }) => kind === first.kind && value === first.value)
    ? [{ kind: first.kind, value: first.value }]
    : [];
}

/** The IBANs in a document's text. */
export const ibansIn = (text: string): string[] => [
  ...new Set(withCountry(oneLine(text)).flatMap(({ kind, value }) => (kind === "account" ? [value] : []))),
];

/**
 * The numbers of each payment, from the document and the text stored for the payment, in which long ones have only their
 * last four digits. So it works the same for a payment imported long ago. What could be two different numbers is left
 * out. `isOwn`: whether an IBAN is that of the payment's own account.
 */
export function numbersOfPayments(
  document: string,
  payments: { text: string; isOwn: (iban: string) => boolean }[],
): PaymentNumber[][] {
  const line = oneLine(document);
  const byEnd = Map.groupBy(
    [...withCountry(line), ...referencesIn(line)].flatMap((number) =>
      endsOf(number, line).map((end) => ({ kind: number.kind, value: number.value, end })),
    ),
    ({ end }) => end,
  );
  const byLabel = Map.groupBy(
    labeledIn(line).flatMap((labeled) =>
      beginnings(labeled).map(([key, value]) => ({ key: labeled.label + key, value })),
    ),
    ({ key }) => key,
  );
  return payments.map(({ text, isOwn }) => {
    // Normalized before it was stored: again would change its "…".
    const stored = text.toUpperCase();
    const labeled = labeledIn(stored);
    const ofLabels = labeled.flatMap(({ label, text: printed }) => {
      const kind = LABELED[label];
      const found = byLabel.get(label + short(printed.trim())) ?? [];
      return kind ? only(found.map(({ value }) => ({ kind, value: plainNumber(value) }))) : [];
    });
    const rest = labeled.reduceRight((left, { start, end }) => `${left.slice(0, start)} ${left.slice(end)}`, stored);
    const ofEnds = [...rest.matchAll(/…(\d{4})(?!\d)/g)].flatMap(([, end = ""]) =>
      only((byEnd.get(end) ?? []).filter(({ kind, value }) => kind !== "account" || !isOwn(value))),
    );
    const all = [...ofLabels, ...ofEnds].filter(({ value }) => /[1-9A-Z]/.test(value) && value !== "NOTPROVIDED");
    return [...new Map(all.map((number) => [number.kind + number.value, number])).values()];
  });
}
