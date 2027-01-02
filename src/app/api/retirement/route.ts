import { z } from "zod";
import { maxPercent, type Assumptions } from "@/lib/forecast";
import { forUser, json } from "@/server/auth/http";
import { saveAssumptions } from "@/server/retirement";

const percent = (key: keyof Assumptions) =>
  z
    .string()
    .regex(/^\d{1,2}\.\d{2}$/, { abort: true })
    .refine((value) => Number(value) <= maxPercent(key));
const body = z.strictObject({
  inflation: percent("inflation"),
  health: percent("health"),
  cash: percent("cash"),
  bonds: percent("bonds"),
  shares: percent("shares"),
  other: percent("other"),
  payoutTax: percent("payoutTax"),
});

/**
 * POST /api/retirement: what the forecasts of the whole family assume, in percent. For everybody in the family.
 *
 * @error 400 - the input is wrong
 */
export const POST = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  await saveAssumptions(user.id, input.data);
  return json({});
});
