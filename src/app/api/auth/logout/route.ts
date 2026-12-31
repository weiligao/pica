import { clearCookie, forUser, json } from "@/server/auth/http";
import { endSession, SESSION_COOKIE } from "@/server/auth/session";

/** POST /api/auth/logout: signs out on this browser. */
export const POST = forUser(async (_user, request) => {
  await endSession(request);
  return clearCookie(json({}), SESSION_COOKIE);
});
