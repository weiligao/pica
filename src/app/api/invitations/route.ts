import { forOwner, json } from "@/server/auth/http";
import { invite } from "@/server/auth/users";

/** POST /api/invitations: the token of a new invitation to the family, for the owner only. The link is shown once. */
export const POST = forOwner(async () => json({ token: await invite() }));
