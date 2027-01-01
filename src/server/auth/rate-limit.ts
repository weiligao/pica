import "server-only";
import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { withDb } from "@/server/db/client";
import { rateLimits } from "@/server/db/schema";

const PER_MINUTE = 30;
const IMPORT_PER_DAY = 3000;
const MINUTE = 60_000;

/**
 * Counts a request that signs in or changes an account, and tells whether the client may go on. Codes and tokens are too
 * long to guess; this keeps strangers from filling the database.
 */
export async function isUnderRateLimit({ headers }: Pick<Request, "headers">): Promise<boolean> {
  // On Vercel, the platform sets this header, so its first address is the real one.
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  // Keyed with a secret every installation has, so that the stored value can't be traced back by trying all addresses.
  const client = createHmac("sha256", process.env.APP_DATABASE_URL ?? "")
    .update(`rate-limit:${ip}`)
    .digest("hex");
  return (await countOf(client, MINUTE)) <= PER_MINUTE;
}

/**
 * The same for requests with the connection key, together: many more than the first import of some years needs, and few
 * enough that a stolen key can't fill the database. A dry run has a limit of its own, to leave the import's as it was.
 */
export const isUnderImportLimit = async (isDryRun: boolean) =>
  (await countOf(isDryRun ? "dry-run" : "import", 24 * 60 * MINUTE)) <= IMPORT_PER_DAY;

/** Counts a request and returns how many there were since the first one, which starts the time again after `length`. */
async function countOf(client: string, length: number): Promise<number> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + length);
  return withDb(async (db) => {
    await db.delete(rateLimits).where(lt(rateLimits.expiresAt, now));
    const [row] = await db
      .insert(rateLimits)
      .values({ client, count: 1, expiresAt })
      .onConflictDoUpdate({ target: rateLimits.client, set: { count: sql`${rateLimits.count} + 1` } })
      .returning({ count: rateLimits.count });
    return row?.count ?? 0;
  });
}
