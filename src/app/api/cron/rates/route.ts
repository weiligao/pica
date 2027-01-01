import { forVercel } from "@/server/auth/cron";
import { json } from "@/server/auth/http";
import { updateRates } from "@/server/currencies";

/**
 * GET /api/cron/rates: fetches new exchange rates. Called daily by Vercel (`vercel.json`), after the European Central
 * Bank has published them at around 16:00.
 *
 * @success 200 - { days }: how many days are new; none on weekends and holidays
 * @error 401 - without the secret
 */
export const GET = forVercel(async () => json({ days: await updateRates() }));
