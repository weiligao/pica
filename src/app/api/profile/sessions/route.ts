import { forUser, json } from "@/server/auth/http";
import { endOtherSessions } from "@/server/auth/session";
import { withDb } from "@/server/db/client";

/** DELETE /api/profile/sessions: signs the person out everywhere but in this browser. */
export const DELETE = forUser(async (user, request) => {
  await withDb((db) => endOtherSessions(db, user.id, request));
  return json({});
});
