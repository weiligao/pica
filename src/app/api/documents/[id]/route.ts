import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { closeDocument, undoImport } from "@/server/import/review";

const body = z.strictObject({ status: z.enum(["undone", "closed"]) });

/**
 * PATCH /api/documents/:id: takes an import back (`undone`), for the owner only, or is done with a file that waited
 * (`closed`), for everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 403 - only the owner can take an import back
 * @error 404 - there is no such document, or it isn't imported or waiting anymore
 */
export const PATCH = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  if (input.data.status === "undone" && !user.isOwner) {
    return json({ error: "not_allowed" }, 403);
  }
  const change = input.data.status === "undone" ? undoImport : closeDocument;
  return id.success && (await change(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
