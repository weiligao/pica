import { z } from "zod";
import { TOTAL_CURRENCIES } from "@/lib/currency";
import { areAgesPossible, MAX_LAST_AGE, MAX_RETIREMENT_AGE, MIN_RETIREMENT_AGE } from "@/lib/forecast";
import { AMOUNT_FORMAT, toCents } from "@/lib/import/amounts";
import { swissToday } from "@/lib/properties";
import { forUser, json } from "@/server/auth/http";
import { removePlan, savePlan } from "@/server/retirement";

type Context = { params: Promise<{ id: string }> };
/** Far more than anybody spends in a month. */
const MAX_AMOUNT = BigInt(100_000_000);
const amount = z
  .string()
  .regex(AMOUNT_FORMAT, { abort: true })
  .refine((value) => toCents(value) >= BigInt(0) && toCents(value) <= MAX_AMOUNT);
const body = z
  .strictObject({
    birthYear: z.int(),
    retirementAge: z.int().min(MIN_RETIREMENT_AGE).max(MAX_RETIREMENT_AGE),
    lastAge: z.int().max(MAX_LAST_AGE),
    currency: z.enum(TOTAL_CURRENCIES),
    spending: amount,
    saving: amount,
    otherIncome: amount,
    ahv: amount.nullable(),
    germanPension: amount.nullable(),
  })
  .refine((plan) => areAgesPossible(plan, Number(swissToday().slice(0, 4))));

/**
 * POST /api/retirement/:id: what somebody's forecast starts from. Replaces what was there. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such person
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return (await savePlan(user.id, (await params).id, input.data)) ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/retirement/:id: deletes it. For everybody in the family.
 *
 * @error 404 - there is none
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) =>
  (await removePlan(user.id, (await params).id)) ? json({}) : json({ error: "not_found" }, 404),
);
