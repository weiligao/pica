import { forVercel } from "@/server/auth/cron";
import { json } from "@/server/auth/http";
import { lookUpInstruments } from "@/server/holdings";

/** The register can take a while. */
export const maxDuration = 180;

/**
 * GET /api/cron/instruments: looks up what new securities invest in. Called daily by Vercel (`vercel.json`).
 *
 * @success 200 - { found }: how many ESMA's register knows of those it was asked for
 * @error 401 - without the secret
 */
export const GET = forVercel(async () => json({ found: await lookUpInstruments() }));
