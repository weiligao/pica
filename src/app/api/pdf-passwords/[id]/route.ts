import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { removePdfPassword } from "@/server/import/pdf-passwords";

interface Context {
  params: Promise<{ id: string }>;
}

/**
 * DELETE /api/pdf-passwords/:id: removes a saved password. For everybody in the family.
 *
 * @error 404 - there is no such password
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removePdfPassword(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
