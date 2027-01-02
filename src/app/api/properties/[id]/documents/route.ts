import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { assignDocument, unassignDocument } from "@/server/property-documents";

type Context = { params: Promise<{ id: string }> };
const body = z.strictObject({ document: z.uuid() });

const change = (run: typeof assignDocument) =>
  forUser<Context>(async (user, request, { params }) => {
    const id = z.uuid().safeParse((await params).id);
    const input = body.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return json({ error: "invalid" }, 400);
    }
    return id.success && (await run(user.id, id.data, input.data.document))
      ? json({})
      : json({ error: "not_found" }, 404);
  });

/**
 * POST /api/properties/:id/documents: says that a filed document is about it. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such property, or no such document that can be about one
 */
export const POST = change(assignDocument);

/**
 * DELETE /api/properties/:id/documents: takes that back. The document itself stays. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - it isn't assigned
 */
export const DELETE = change(unassignDocument);
