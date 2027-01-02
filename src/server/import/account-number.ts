import "server-only";
import { createHmac } from "node:crypto";
import type { AccountType } from "@/lib/accounts";
import { plainNumber } from "@/lib/import/numbers";
import { nameWords } from "@/lib/import/value";
import type { NumberMark } from "@/server/db/schema";

const END = 4;

/**
 * Keyed, because there are few enough account numbers to try them all. One number can have an account per currency. A
 * new key makes Pica forget which numbers belong to which account.
 */
function fingerprintOf(plain: string, currency: string): string {
  const key = process.env.ACCOUNT_NUMBER_KEY ?? "";
  if (key.length < 32) {
    throw new Error("ACCOUNT_NUMBER_KEY is not set, or shorter than 32 characters");
  }
  return createHmac("sha256", key).update(`${currency}:${plain}`).digest("hex");
}

/** With the name of a part that has no number of its own: no number contains "#". */
const withPart = (plain: string, part: string | null) =>
  part === null ? plain : `${plain}#${part.toLowerCase().replace(/\s+/g, " ")}`;

/** `part`: the name of a part of the account, such as a savings pot, that has no number of its own. */
export function markOf(printed: string, currency: string, part: string | null = null): NumberMark {
  const plain = plainNumber(printed);
  return { fingerprint: fingerprintOf(withPart(plain, part), currency), length: plain.length, end: plain.slice(-END) };
}

/** For an account without any number: whose it is, at which bank and of which type, as if that were its number. */
export const markOfName = (name: string, bank: string, type: AccountType, currency: string): NumberMark => ({
  fingerprint: fingerprintOf(`name:${type}:${bank.toLowerCase()}:${nameWords(name).join(" ")}`, currency),
  length: 0,
  end: "",
});

/** Whether the number is printed in a text, by trying every place that ends like it. */
export function isPrinted(
  { fingerprint, length, end }: NumberMark,
  currency: string,
  text: string,
  part: string | null = null,
): boolean {
  const plain = plainNumber(text);
  for (let at = plain.indexOf(end); at !== -1; at = plain.indexOf(end, at + 1)) {
    const start = at + END - length;
    if (start >= 0 && fingerprintOf(withPart(plain.slice(start, start + length), part), currency) === fingerprint) {
      return true;
    }
  }
  return false;
}
