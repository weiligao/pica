import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { answerNewAccounts, confirmFigures } from "@/server/import/review";

const ids = z.array(z.uuid()).min(1).max(500);
const body = z.union([
  z.strictObject({ ids, holder: z.string().min(1).max(100) }),
  z.strictObject({ ids, isRight: z.literal(true) }),
]);

/**
 * PATCH /api/flags: says whose several new accounts are, or that several figures are right, all or none.
 * For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - none of the questions is open, or there is no such holder
 */
export const PATCH = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const { data } = input;
  const isAnswered = await ("holder" in data
    ? answerNewAccounts(user.id, data.ids, data.holder)
    : confirmFigures(user.id, data.ids));
  return isAnswered ? json({}) : json({ error: "not_found" }, 404);
});
