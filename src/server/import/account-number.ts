import "server-only";
import { createHmac } from "node:crypto";
import { plainNumber } from "@/lib/import/numbers";

/** Enough to recognize a number, and to find it in a document, without keeping it. */
export interface NumberMark {
  fingerprint: string;
  length: number;
  end: string;
}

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

export function markOf(printed: string, currency: string): NumberMark {
  const plain = plainNumber(printed);
  return { fingerprint: fingerprintOf(plain, currency), length: plain.length, end: plain.slice(-END) };
}

/** Whether the number is printed in a text, by trying every place that ends like it. */
export function isPrinted({ fingerprint, length, end }: NumberMark, currency: string, text: string): boolean {
  const plain = plainNumber(text);
  for (let at = plain.indexOf(end); at !== -1; at = plain.indexOf(end, at + 1)) {
    const start = at + END - length;
    if (start >= 0 && fingerprintOf(plain.slice(start, start + length), currency) === fingerprint) {
      return true;
    }
  }
  return false;
}
