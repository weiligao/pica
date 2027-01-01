import { forUser, json } from "@/server/auth/http";
import { signOutOthers } from "@/server/auth/users";

/** DELETE /api/profile/sessions: signs the person out everywhere but in this browser. The owner's open invitations end too. */
export const DELETE = forUser(async (user, request) => {
  await signOutOthers(user.id, request);
  return json({});
});
