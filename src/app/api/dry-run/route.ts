import { forOwner, json } from "@/server/auth/http";
import { endDryRun, startDryRun } from "@/server/import/dry-run";

/**
 * POST /api/dry-run: from now on, nothing is imported, only tried. For the owner only, like DELETE.
 *
 * @error 403 - not the owner
 */
export const POST = forOwner(async () => {
  await startDryRun();
  return json({});
});

/** DELETE /api/dry-run: deletes what was noted in the dry run. Imports are real again. */
export const DELETE = forOwner(async () => {
  await endDryRun();
  return json({});
});
