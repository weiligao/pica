import { forVercel } from "@/server/auth/cron";
import { json } from "@/server/auth/http";
import { updateRates } from "@/server/currencies";
import { dropOldDryRunFiles } from "@/server/import/dry-run";
import { dropExpired } from "@/server/import/uploads";

/**
 * GET /api/cron/rates: fetches new exchange rates. Called daily by Vercel (`vercel.json`), after the European Central
 * Bank has published them at around 16:00. Also deletes what the import keeps only for a while.
 *
 * @success 200 - { days }: how many days are new; none on weekends and holidays
 * @error 401 - without the secret
 */
export const GET = forVercel(async () => {
  // First, so that an error there doesn't keep what should be gone.
  await dropExpired();
  await dropOldDryRunFiles();
  return json({ days: await updateRates() });
});
