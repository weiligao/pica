import { guard, json } from "@/server/auth/http";
import { startSignIn } from "@/server/auth/passkeys";

/**
 * POST /api/auth/login/options: starts signing in.
 *
 * @success 200 - PublicKeyCredentialRequestOptionsJSON
 */
export async function POST(request: Request) {
  const blocked = await guard(request);
  if (blocked) {
    return blocked;
  }
  const { options, cookie } = await startSignIn(request);
  const response = json(options);
  response.cookies.set(cookie);
  return response;
}
