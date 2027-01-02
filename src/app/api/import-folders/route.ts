import { z } from "zod";
import { cleanPath } from "@/lib/import/folder-path";
import { forOwner, json } from "@/server/auth/http";
import { saveImportFolders } from "@/server/import/folders";

const path = z
  .string()
  .max(1000)
  .transform((typed, context) => {
    const cleaned = cleanPath(typed);
    if (cleaned === null) {
      context.addIssue({ code: "custom" });
      return z.NEVER;
    }
    return cleaned;
  })
  .nullable();
const body = z.strictObject({ folder: path, dryRunFolder: path });

/**
 * PATCH /api/import-folders: where Claude finds the inbox, in a real import and in a dry run. For the owner only.
 *
 * @success 200 - it is saved, as `folder` and `dryRunFolder`
 * @error 400 - one of them can't be a path
 * @error 403 - not the owner
 */
export const PATCH = forOwner(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  await saveImportFolders(user.id, input.data);
  return json(input.data);
});
