import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import type { SessionUser } from "@/server/auth/session";
import { answerFigures, answerNewAccounts, answerNewNumber, correctNewNumber } from "@/server/import/review";

const body = z.union([
  z.strictObject({ holder: z.string().min(1).max(100).nullable() }),
  z.strictObject({ isSameAccount: z.boolean() }),
  z.strictObject({ isRight: z.boolean() }),
]);

async function give(user: SessionUser, id: string, answer: z.infer<typeof body>): Promise<boolean> {
  if ("holder" in answer) {
    return answerNewAccounts(user.id, [id], answer.holder);
  }
  if ("isRight" in answer) {
    return answerFigures(user.id, id, answer.isRight);
  }
  const { isSameAccount } = answer;
  return (
    (await answerNewNumber(user.id, id, isSameAccount)) ||
    (user.isOwner && !isSameAccount && correctNewNumber(user.id, id))
  );
}

/**
 * PATCH /api/flags/:id: answers a question about an import: whose a new account is, whether a new number belongs to
 * the same account, or whether a balance is right. For everybody in the family. Only the owner can still say afterwards that it is another account.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such open question, or no such holder
 */
export const PATCH = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isAnswered = id.success && (await give(user, id.data, input.data));
  return isAnswered ? json({}) : json({ error: "not_found" }, 404);
});
