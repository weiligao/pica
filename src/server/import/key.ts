import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/** As `npm run connection-key` makes it: its last day is part of the key, so it can't be changed without the hash. */
const KEY = /^pica_(\d{4}-\d{2}-\d{2})_[\w-]{43}$/;

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/**
 * Whether a request carries the connection key. Only its hash is stored (`IMPORT_KEY_HASH`); without one, the import
 * is off.
 */
export function hasConnectionKey(request: Request, now = new Date()): boolean {
  const stored = Buffer.from(process.env.IMPORT_KEY_HASH ?? "", "hex");
  const key = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  const lastDay = KEY.exec(key)?.[1];
  const given = sha256(key);
  return (
    lastDay !== undefined &&
    now.toISOString().slice(0, 10) <= lastDay &&
    stored.length === given.length &&
    timingSafeEqual(stored, given)
  );
}
