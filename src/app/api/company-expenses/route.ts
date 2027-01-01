import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { setRepaid } from "@/server/company-expenses";

const body = z.strictObject({ paymentIds: z.array(z.uuid()).min(1), isRepaid: z.boolean() });

/**
 * PATCH /api/company-expenses: notes whether work expenses were paid back. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - none of them is marked as a work expense
 */
export const PATCH = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = await setRepaid(user.id, input.data.paymentIds, input.data.isRepaid);
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
