import { z } from "zod";
import { TOTAL_CURRENCIES } from "@/lib/currency";
import { forUser, json } from "@/server/auth/http";
import { setTotalsCurrency } from "@/server/currencies";

const body = z.strictObject({ totalsCurrency: z.enum(TOTAL_CURRENCIES) });

/**
 * PATCH /api/profile: changes the currency this person sees totals in.
 *
 * @success 200 - it is saved
 * @error 400 - the input is wrong
 */
export const PATCH = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  await setTotalsCurrency(user.id, input.data.totalsCurrency);
  return json({});
});
