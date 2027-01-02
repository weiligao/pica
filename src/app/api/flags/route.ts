import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { answerNewAccounts } from "@/server/import/review";

const body = z.strictObject({ ids: z.array(z.uuid()).min(1).max(500), holder: z.string().min(1).max(100) });

/**
 * PATCH /api/flags: says whose several new accounts are, all or none. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - none of the questions is open, or there is no such holder
 */
export const PATCH = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isAnswered = await answerNewAccounts(user.id, input.data.ids, input.data.holder);
  return isAnswered ? json({}) : json({ error: "not_found" }, 404);
});
