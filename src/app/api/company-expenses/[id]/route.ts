import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { markPayment } from "@/server/company-expenses";

const body = z.strictObject({ isCompanyExpense: z.boolean() });

/**
 * PATCH /api/company-expenses/:id: marks a payment as a work expense, or its repayment, or takes the mark away. For
 * everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such payment
 */
export const PATCH = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = id.success && (await markPayment(user.id, id.data, input.data.isCompanyExpense));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
