import { z } from "zod";
import { removeExtra } from "@/server/amortization";
import { forUser, json } from "@/server/auth/http";

/**
 * DELETE /api/repayments/:id: removes a single repayment planned for a mortgage or loan. For everybody in the family.
 *
 * @error 404 - there is no such repayment
 */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeExtra(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
