import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { clearCookie, forUser, json } from "@/server/auth/http";
import { CEREMONY_COOKIE, isConfirmed } from "@/server/auth/passkeys";
import { replaceRecoveryCode } from "@/server/auth/users";

/**
 * POST /api/profile/recovery-code: a new recovery code, shown once; the old one ends. The body is the passkey's answer
 * to `/api/profile/confirm`.
 *
 * @error 403 - not confirmed with a passkey of this person
 */
export const POST = forUser(async (user, request) => {
  const answer = (await request.json().catch(() => null)) as AuthenticationResponseJSON | null;
  if (!answer || !(await isConfirmed(request, answer, user.id, "recovery_code"))) {
    return json({ error: "not_confirmed" }, 403);
  }
  return clearCookie(json({ recoveryCode: await replaceRecoveryCode(user.id) }), CEREMONY_COOKIE);
});
