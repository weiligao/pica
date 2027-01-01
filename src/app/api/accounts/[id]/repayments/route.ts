import { z } from "zod";
import { amount, day } from "@/app/api/repayment-input";
import { saveExtra } from "@/server/amortization";
import { forUser, json } from "@/server/auth/http";

const body = z.strictObject({ day, amount });

/**
 * POST /api/accounts/:id/repayments: saves a single repayment somebody plans for a mortgage or loan, instead of one on
 * the same day. For everybody in the family.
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
  const isSaved = id.success && (await saveExtra(user.id, id.data, input.data));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
