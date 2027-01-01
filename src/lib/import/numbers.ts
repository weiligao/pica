/** An account number however it is printed: without spaces, dots and hyphens, in capitals. */
export const plainNumber = (printed: string) => printed.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** What can stand between the groups of a number. */
const GAP = "[ ./-]{0,3}";
/** An IBAN. Each group has a digit, so that it doesn't swallow the next word. */
const IBAN = new RegExp(
  `(?<![A-Z0-9])[A-Z]{2}\\d{2}(?:${GAP}(?=[A-Z]*\\d)[A-Z0-9]{4}){2,7}(?:${GAP}(?=[A-Z]*\\d)[A-Z0-9]{1,3})?(?![A-Z0-9])`,
  "gi",
);
const DAY = "(?:0?[1-9]|[12]\\d|3[01])";
const MONTH = "(?:0?[1-9]|1[0-2])";
const YEAR = "(?:19|20)\\d{2}";
/** Dates and amounts, which stay, or else a long number. */
const LONG_NUMBER = new RegExp(
  [
    `(?<!\\d)(${[
      `${DAY}([./-])${MONTH}\\2(?:${YEAR}|\\d{2})`,
      `${YEAR}([./-])${MONTH}\\3${DAY}`,
      `${YEAR}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])`,
      "\\d{1,3}([.,'’ ])\\d{3}(?:\\4\\d{3}){0,2}[.,]\\d{2}",
      "\\d{1,7}[.,]\\d{2}",
    ].join("|")})(?![./-]?\\d)`,
    `\\d(?:${GAP}\\d){7,}`,
  ].join("|"),
  "g",
);

const lastFour = (number: string) => `…${number.replace(/\D/g, "").slice(-4)}`;

/** Leaves only the last four digits of long numbers, such as accounts and cards, in a text or a file's name. */
export const shortenNumbers = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .replace(IBAN, lastFour)
    .replace(LONG_NUMBER, (number, kept?: string) => kept ?? lastFour(number));
