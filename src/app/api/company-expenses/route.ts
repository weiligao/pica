import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { decline, setRepaid, setRepaidWith } from "@/server/company-expenses";

const paymentIds = z.array(z.uuid()).min(1);
const body = z.union([
  z.strictObject({ paymentIds, isRepaid: z.boolean() }),
  z.strictObject({ paymentIds, salaryId: z.uuid() }),
]);

/**
 * PATCH /api/company-expenses: notes whether work expenses were paid back, or with which salary. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - none of them is marked as a work expense, or the salary is missing or too low
 */
export const PATCH = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const { data } = input;
  const isSaved =
    "salaryId" in data
      ? await setRepaidWith(user.id, data.paymentIds, data.salaryId)
      : await setRepaid(user.id, data.paymentIds, data.isRepaid);
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/company-expenses: takes the mark away from work expenses the employer declined. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - none of them is marked as a work expense
 */
export const DELETE = forUser(async (user, request) => {
  const input = z.strictObject({ paymentIds }).safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return (await decline(user.id, input.data.paymentIds)) ? json({}) : json({ error: "not_found" }, 404);
});
