import { clearCookie, forOwner, json } from "@/server/auth/http";
import { CEREMONY_COOKIE, hasConfirmed } from "@/server/auth/passkeys";
import { invite } from "@/server/auth/users";

/**
 * POST /api/invitations: the token of a new invitation to the family, for the owner only. The link is shown once. The
 * body is the passkey's answer to `/api/profile/confirm`.
 *
 * @error 403 - not the owner, or not confirmed with one of their passkeys
 */
export const POST = forOwner(async (user, request) => {
  if (!(await hasConfirmed(request, user.id, "invite"))) {
    return json({ error: "not_confirmed" }, 403);
  }
  return clearCookie(json({ token: await invite() }), CEREMONY_COOKIE);
});
