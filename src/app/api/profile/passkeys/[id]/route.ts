import { clearCookie, forUser, json } from "@/server/auth/http";
import { CEREMONY_COOKIE, hasConfirmed } from "@/server/auth/passkeys";
import { removePasskey } from "@/server/auth/users";

/**
 * DELETE /api/profile/passkeys/:id: removes one of the signed-in person's passkeys and signs them out everywhere else.
 * The body is the passkey's answer to `/api/profile/confirm`.
 *
 * @error 403 - not confirmed with a passkey of this person
 * @error 404 - it isn't theirs
 * @error 409 - it is their last one
 */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  if (!(await hasConfirmed(request, user.id, "remove_passkey"))) {
    return json({ error: "not_confirmed" }, 403);
  }
  const result = await removePasskey(user.id, (await params).id, request);
  return clearCookie(json({ result }, { removed: 200, not_found: 404, last: 409 }[result]), CEREMONY_COOKIE);
});
