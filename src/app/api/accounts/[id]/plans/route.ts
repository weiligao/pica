import { z } from "zod";
import { INTERVALS } from "@/lib/amortization";
import { savePlan } from "@/server/amortization";
import { forUser, json } from "@/server/auth/http";

const day = z.iso.date().refine((value) => value >= "1950-01-01" && value < "2200-01-01");
const positive = (format: RegExp) =>
  z
    .string()
    .regex(format)
    .refine((value) => /[1-9]/.test(value));
const body = z
  .strictObject({
    firstDay: day,
    lastDay: day.nullable(),
    every: z.enum(INTERVALS),
    amount: positive(/^\d{1,12}(\.\d{1,2})?$/),
    rate: positive(/^\d{1,2}(\.\d{1,6})?$/).nullable(),
  })
  .refine(({ firstDay, lastDay }) => lastDay === null || firstDay <= lastDay)
  .refine(({ lastDay, rate }) => rate === null || lastDay !== null);

/**
 * POST /api/accounts/:id/plans: saves how a mortgage or loan is paid back, instead of a plan from the same day. For
 * everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such mortgage or loan
 */
export const POST = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = id.success && (await savePlan(user.id, id.data, input.data));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
