import { forUser, json } from "@/server/auth/http";
import { removePasskey } from "@/server/auth/users";

/**
 * DELETE /api/profile/passkeys/:id: removes one of the signed-in person's passkeys.
 *
 * @error 404 - it isn't theirs
 * @error 409 - it is their last one
 */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, _request, { params }) => {
  const result = await removePasskey(user.id, (await params).id);
  return json({ result }, { removed: 200, not_found: 404, last: 409 }[result]);
});
