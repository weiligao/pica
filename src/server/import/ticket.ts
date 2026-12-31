import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Cents } from "@/lib/import/amounts";
import type { Filing } from "@/lib/import/statement";

const MINUTES = 10;

/** What a checked reading still has to prove against its document. */
export interface Expected extends Filing {
  amounts: Cents[];
}

/** With the key's hash, so a new connection key also ends the open tickets. Its holder could make one, but may upload anyway. */
function signature(payload: string): Buffer {
  const secret = process.env.IMPORT_KEY_HASH;
  if (!secret) {
    throw new Error("IMPORT_KEY_HASH is not set");
  }
  return createHmac("sha256", secret).update(`upload:${payload}`).digest();
}

/**
 * Permission to upload the document of one reading, for a few minutes. It carries what the check needs, because
 * nothing is stored yet; so it isn't single-use yet either.
 */
export function issueTicket({ name, folder, amounts }: Expected, now = Date.now()): string {
  const content = { name, folder, amounts: amounts.map(String), expires: now + MINUTES * 60_000 };
  const payload = Buffer.from(JSON.stringify(content)).toString("base64url");
  return `${payload}.${signature(payload).toString("base64url")}`;
}

/** Null for a ticket that is forged, changed or expired. */
export function openTicket(ticket: string, now = Date.now()): Expected | null {
  const [payload = "", mac = ""] = ticket.split(".");
  const given = Buffer.from(mac, "base64url");
  const wanted = signature(payload);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return null;
  }
  const { name, folder, amounts, expires } = JSON.parse(Buffer.from(payload, "base64url").toString());
  return now < expires ? { name, folder, amounts: amounts.map(BigInt) } : null;
}
