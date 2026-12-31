import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { clearCookie, guard, json } from "@/server/auth/http";
import { CEREMONY_COOKIE, finishSignIn } from "@/server/auth/passkeys";
import { cookieOf, sessionCookie } from "@/server/auth/session";

/**
 * POST /api/auth/login/verify: signs in on this browser.
 *
 * @success 200 - {}
 * @error 400 - the passkey is unknown or didn't verify
 */
export async function POST(request: Request) {
  const blocked = await guard(request);
  if (blocked) {
    return blocked;
  }
  const answer = (await request.json().catch(() => null)) as AuthenticationResponseJSON | null;
  const token = answer && (await finishSignIn(request, cookieOf(request, CEREMONY_COOKIE), answer));
  if (!token) {
    return json({ error: "not_verified" }, 400);
  }
  const response = clearCookie(json({}), CEREMONY_COOKIE);
  response.cookies.set(sessionCookie(token));
  return response;
}
