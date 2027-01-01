import { createHash, timingSafeEqual } from "node:crypto";
import { json } from "@/server/auth/http";
import { updateRates } from "@/server/currencies";

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/** Vercel sends `CRON_SECRET` along. Without one, nobody gets in. */
function isVercel(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  return !!secret && timingSafeEqual(sha256(given), sha256(`Bearer ${secret}`));
}

/**
 * GET /api/cron/rates: fetches new exchange rates. Called daily by Vercel (`vercel.json`), after the European Central
 * Bank has published them at around 16:00.
 *
 * @success 200 - { days }: how many days are new; none on weekends and holidays
 * @error 401 - without the secret
 */
export async function GET(request: Request) {
  return isVercel(request) ? json({ days: await updateRates() }) : json({ error: "signed_out" }, 401);
}
