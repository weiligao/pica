import { z } from "zod";
import { forOwner, json } from "@/server/auth/http";
import { answerNewAccount, answerNewNumber } from "@/server/import/review";

const body = z.union([
  z.strictObject({ holder: z.string().min(1).max(100).nullable() }),
  z.strictObject({ isSameAccount: z.boolean() }),
]);

/**
 * PATCH /api/flags/:id: answers a question about an import: whose a new account is, or whether a new number belongs to
 * the same account. For the owner only.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such open question, or no such holder
 */
export const PATCH = forOwner<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isAnswered =
    id.success &&
    ("holder" in input.data
      ? await answerNewAccount(user.id, id.data, input.data.holder)
      : await answerNewNumber(user.id, id.data, input.data.isSameAccount));
  return isAnswered ? json({}) : json({ error: "not_found" }, 404);
});
