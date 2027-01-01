/** Vercel's daily jobs (`vercel.json`). */
import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { json } from "@/server/auth/http";

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/** A route only for Vercel, which sends `CRON_SECRET` along. Without one, nobody gets in. */
export const forVercel = (run: () => Promise<Response>) => (request: Request) => {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const isVercel = !!secret && timingSafeEqual(sha256(given), sha256(`Bearer ${secret}`));
  return isVercel ? run() : Promise.resolve(json({ error: "signed_out" }, 401));
};
