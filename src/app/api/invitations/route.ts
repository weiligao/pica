import { forUser, json } from "@/server/auth/http";
import { invite } from "@/server/auth/users";

/** POST /api/invitations: the token of a new invitation to the family. The link is shown once. */
export const POST = forUser(async () => json({ token: await invite() }));
