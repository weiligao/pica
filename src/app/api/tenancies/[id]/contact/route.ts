import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { deleteContact } from "@/server/tenancies";

type Context = { params: Promise<{ id: string }> };

/**
 * DELETE /api/tenancies/:id/contact: deletes the phone number and e-mail of a tenancy that is over. For everybody in the
 * family.
 *
 * @error 404 - there is no such tenancy, it isn't over, or it has neither
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await deleteContact(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
