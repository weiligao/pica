import { forOwner, forOwnerToRead, json } from "@/server/auth/http";
import { dryRunVersion, endDryRun, startDryRun } from "@/server/import/dry-run";

/**
 * GET /api/dry-run: a `version` that changes when Claude has done something in the dry run; null if none is on. For
 * the owner only, like the others.
 *
 * @error 401 - not signed in
 * @error 403 - not the owner
 */
export const GET = forOwnerToRead(async ({ id }) => json({ version: await dryRunVersion(id) }));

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
