import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { removeAbsence } from "@/server/import/review";

/**
 * DELETE /api/absences/:id: a statement noted as not existing is missed again. For everybody in the family.
 *
 * @error 404 - there is no such note
 */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeAbsence(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
