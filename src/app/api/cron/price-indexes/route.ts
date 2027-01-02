import { forVercel } from "@/server/auth/cron";
import { json } from "@/server/auth/http";
import { updateIndexes } from "@/server/price-indexes";

/**
 * GET /api/cron/price-indexes: fetches new values of the consumer price indexes, for index rents. Called daily by
 * Vercel (`vercel.json`).
 *
 * @success 200 - { updated }: the countries with new values
 * @error 401 - without the secret
 */
export const GET = forVercel(async () => json({ updated: await updateIndexes() }));
