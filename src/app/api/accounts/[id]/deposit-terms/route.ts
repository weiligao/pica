import { z } from "zod";
import { day, positive } from "@/app/api/repayment-input";
import { forUser, json } from "@/server/auth/http";
import { removeDepositTerms, saveDepositTerms } from "@/server/deadlines";

interface Params {
  params: Promise<{ id: string }>;
}
const body = z.strictObject({ rate: positive(/^\d{1,2}(\.\d{1,6})?$/).nullable(), lastDay: day });

/**
 * POST /api/accounts/:id/deposit-terms: saves the interest and the last day of a time deposit, instead of those typed
 * in before. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such time deposit
 */
export const POST = forUser<Params>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = id.success && (await saveDepositTerms(user.id, id.data, input.data));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/accounts/:id/deposit-terms: removes what was typed in. For everybody in the family.
 *
 * @error 404 - nothing was
 */
export const DELETE = forUser<Params>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeDepositTerms(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
