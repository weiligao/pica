import "server-only";
import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { withDb } from "@/server/db/client";
import { rateLimits } from "@/server/db/schema";

const PER_MINUTE = 30;

/**
 * Counts a request that signs in or changes an account, and tells whether the client may go on. Codes and tokens are too
 * long to guess; this keeps strangers from filling the database.
 */
export async function isUnderRateLimit({ headers }: Pick<Request, "headers">): Promise<boolean> {
  // On Vercel, the platform sets this header, so its first address is the real one.
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  // Keyed with a secret every installation has, so that the stored value can't be traced back by trying all addresses.
  const client = createHmac("sha256", process.env.DATABASE_URL ?? "")
    .update(`rate-limit:${ip}`)
    .digest("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60_000);
  return withDb(async (db) => {
    await db.delete(rateLimits).where(lt(rateLimits.expiresAt, now));
    const [row] = await db
      .insert(rateLimits)
      .values({ client, count: 1, expiresAt })
      .onConflictDoUpdate({ target: rateLimits.client, set: { count: sql`${rateLimits.count} + 1` } })
      .returning({ count: rateLimits.count });
    return (row?.count ?? 0) <= PER_MINUTE;
  });
}
