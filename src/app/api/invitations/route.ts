import { forUser, json } from "@/server/auth/http";
import { invite } from "@/server/auth/users";

/** POST /api/invitations: the token of a new invitation to the signed-in person's group. The link is shown once. */
export const POST = forUser(async (user) => json({ token: await invite(user.id) }));
