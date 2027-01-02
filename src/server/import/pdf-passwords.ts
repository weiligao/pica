/**
 * The passwords of protected PDFs. Everybody in the family saves and removes them, and nobody can read one again: only
 * the import does, to open a file. Claude is never given one.
 */
import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { MAX_PASSWORDS } from "@/lib/pdf-passwords";
import { asUser } from "@/server/db/client";
import { pdfPasswords } from "@/server/db/schema";
import { asOwner } from "./store";

const CIPHER = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Null if this installation has none: passwords can't be saved then. */
function encryptionKey(): Buffer | null {
  const key = process.env.PDF_PASSWORD_KEY ?? "";
  return /^[\da-f]{64}$/i.test(key) ? Buffer.from(key, "hex") : null;
}

export const canSavePdfPasswords = () => encryptionKey() !== null;

function encrypt(password: string, key: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, key, iv, { authTagLength: TAG_BYTES });
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

/** Null if it was encrypted with another key, such as before a leaked one was replaced (docs/EMERGENCY.md). */
function decrypt(secret: string, key: Buffer): string | null {
  const bytes = Buffer.from(secret, "base64");
  const decipher = createDecipheriv(CIPHER, key, bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  try {
    return decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES), undefined, "utf8") + decipher.final("utf8");
  } catch {
    return null;
  }
}

/** All that can be used, for opening a file. */
export async function readPdfPasswords(): Promise<string[]> {
  const key = encryptionKey();
  if (!key) {
    return [];
  }
  const saved = await asOwner(null, (db) => db.select({ secret: pdfPasswords.secret }).from(pdfPasswords));
  return saved.flatMap(({ secret }) => decrypt(secret, key) ?? []);
}

/** What each is for, and whether Pica can still use it. Never the password. */
export async function pdfPasswordsFor(userId: string) {
  const key = encryptionKey();
  const saved = await asUser(userId, (db) =>
    db.select().from(pdfPasswords).orderBy(asc(pdfPasswords.label), asc(pdfPasswords.createdAt)),
  );
  return saved.map(({ id, label, secret }) => ({
    id,
    label,
    isUsable: key !== null && decrypt(secret, key) !== null,
  }));
}

export async function savePdfPassword(
  userId: string,
  label: string,
  password: string,
): Promise<"saved" | "too_many" | "no_key"> {
  const key = encryptionKey();
  if (!key) {
    return "no_key";
  }
  return asUser(userId, async (db) => {
    if ((await db.$count(pdfPasswords)) >= MAX_PASSWORDS) {
      return "too_many";
    }
    await db.insert(pdfPasswords).values({ label, secret: encrypt(password, key) });
    return "saved";
  });
}

/** Returns whether there was such a password. */
export const removePdfPassword = (userId: string, id: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    const removed = await db.delete(pdfPasswords).where(eq(pdfPasswords.id, id)).returning({ id: pdfPasswords.id });
    return removed.length > 0;
  });
