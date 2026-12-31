import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** 256 random bits, for session cookies and links. */
export const newToken = () => randomBytes(32).toString("base64url");

/** What is stored of a token or code. All of them are random and long, so a fast hash is enough. */
export const hashOf = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** Compares without telling, by the time it takes, how much was right. */
export const isSame = (a: string, b: string) => timingSafeEqual(Buffer.from(hashOf(a)), Buffer.from(hashOf(b)));

/** Without letters and digits that look alike. */
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const GROUPS = 5;
const GROUP_LENGTH = 4;

/** A code to write down, such as "7KQM-…", with about 98 random bits. */
export function newRecoveryCode(): string {
  const group = () => Array.from({ length: GROUP_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return Array.from({ length: GROUPS }, group).join("-");
}

/** However somebody types it: small letters, spaces, without hyphens. */
export const recoveryCodeHash = (code: string) => hashOf(code.toUpperCase().replace(/[^A-Z0-9]/g, ""));
