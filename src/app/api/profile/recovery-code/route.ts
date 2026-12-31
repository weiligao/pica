import { forUser, json } from "@/server/auth/http";
import { replaceRecoveryCode } from "@/server/auth/users";

/** POST /api/profile/recovery-code: a new recovery code, shown once; the old one ends. */
export const POST = forUser(async (user) => json({ recoveryCode: await replaceRecoveryCode(user.id) }));
