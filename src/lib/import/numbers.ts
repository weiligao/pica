/** An account number however it is printed: without spaces, dots and hyphens, in capitals. */
export const plainNumber = (printed: string) => printed.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** An IBAN, its groups with or without spaces. Each group has a digit, so that it doesn't swallow the next word. */
const IBAN = /\b[A-Z]{2}\d{2}(?: ?(?=[A-Z]*\d)[A-Z0-9]{4}){2,7}(?: ?(?=[A-Z]*\d)[A-Z0-9]{1,3})?\b/g;
/** Or a date, which stays. */
const LONG_NUMBER = /\b(\d{4}-\d{2}-\d{2})\b|\d(?:[ -]?\d){7,}/g;

/** Leaves only the last four digits of long numbers, such as accounts and cards, in a payment's text. */
export const shortenNumbers = (text: string) =>
  text
    .replace(IBAN, (number) => `…${number.replace(/\D/g, "").slice(-4)}`)
    .replace(LONG_NUMBER, (number, date?: string) => date ?? `…${number.replace(/\D/g, "").slice(-4)}`);
