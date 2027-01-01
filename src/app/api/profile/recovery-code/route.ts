import { clearCookie, forUser, json } from "@/server/auth/http";
import { CEREMONY_COOKIE, hasConfirmed } from "@/server/auth/passkeys";
import { replaceRecoveryCode } from "@/server/auth/users";

/**
 * POST /api/profile/recovery-code: a new recovery code, shown once; the old one ends. The body is the passkey's answer
 * to `/api/profile/confirm`.
 *
 * @error 403 - not confirmed with a passkey of this person
 */
export const POST = forUser(async (user, request) => {
  if (!(await hasConfirmed(request, user.id, "recovery_code"))) {
    return json({ error: "not_confirmed" }, 403);
  }
  return clearCookie(json({ recoveryCode: await replaceRecoveryCode(user.id) }), CEREMONY_COOKIE);
});
