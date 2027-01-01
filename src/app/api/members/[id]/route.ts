import { forOwner, json } from "@/server/auth/http";
import { removeMember } from "@/server/auth/users";

/**
 * DELETE /api/members/:id: removes somebody from the family, for the owner only. They are signed out at once.
 *
 * @error 404 - there is no such person, or it is the owner
 */
export const DELETE = forOwner<{ params: Promise<{ id: string }> }>(async (_user, _request, { params }) =>
  (await removeMember((await params).id)) ? json({}) : json({ error: "not_found" }, 404),
);
