import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { removeResidency } from "@/server/taxes";

/**
 * DELETE /api/tax-residencies/:id: deletes where somebody lived from a day on. For everybody in the family.
 *
 * @error 404 - there is none
 */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeResidency(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
