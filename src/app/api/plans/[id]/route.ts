import { z } from "zod";
import { removePlan } from "@/server/amortization";
import { forUser, json } from "@/server/auth/http";

/**
 * DELETE /api/plans/:id: removes a plan to pay back a mortgage or loan. For everybody in the family.
 *
 * @error 404 - there is no such plan
 */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removePlan(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
