import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { clearCookie, guard, json } from "@/server/auth/http";
import { CEREMONY_COOKIE, finishRegistration } from "@/server/auth/passkeys";
import { cookieOf, sessionCookie, sessionUser } from "@/server/auth/session";

/**
 * POST /api/auth/register/verify: stores the new passkey and signs in.
 *
 * @success 200 - { recoveryCode? }: shown once to who signed up or recovered their account
 * @error 400 - the passkey, or what it was created for, isn't valid anymore
 */
export async function POST(request: Request) {
  const blocked = await guard(request);
  if (blocked) {
    return blocked;
  }
  const answer = (await request.json().catch(() => null)) as RegistrationResponseJSON | null;
  const user = await sessionUser(request);
  const result = answer && (await finishRegistration(request, cookieOf(request, CEREMONY_COOKIE), answer, user?.id));
  if (!result) {
    return json({ error: "not_verified" }, 400);
  }
  const response = clearCookie(json({ recoveryCode: result.recoveryCode }), CEREMONY_COOKIE);
  if (result.token) {
    response.cookies.set(sessionCookie(result.token));
  }
  return response;
}
