import { z } from "zod";
import { MAX_PERCENT } from "@/lib/forecast";
import { forUser, json } from "@/server/auth/http";
import { saveAssumptions } from "@/server/retirement";

const percent = z
  .string()
  .regex(/^\d{1,2}\.\d{2}$/, { abort: true })
  .refine((value) => Number(value) <= MAX_PERCENT);
const body = z.strictObject({ inflation: percent, cash: percent, bonds: percent, shares: percent, other: percent });

/**
 * POST /api/retirement: what the forecasts of the whole family assume, in percent a year. For everybody in the family.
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
