import { forUser, json } from "@/server/auth/http";
import { removePasskey } from "@/server/auth/users";

/**
 * DELETE /api/profile/passkeys/:id: removes one of the signed-in person's passkeys and signs them out everywhere else.
 *
 * @error 404 - it isn't theirs
 * @error 409 - it is their last one
 */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const result = await removePasskey(user.id, (await params).id, request);
  return json({ result }, { removed: 200, not_found: 404, last: 409 }[result]);
});
