import { z } from "zod";
import { CATEGORIES } from "@/lib/categories";
import { forUser, json } from "@/server/auth/http";
import { setCategory } from "@/server/categories";

const body = z.strictObject({ category: z.enum(CATEGORIES), isForPayee: z.boolean() });

/**
 * PATCH /api/payments/:id: sets the category of a payment, or of all with its payee. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such payment, or it has no payee
 */
export const PATCH = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = id.success && (await setCategory(user.id, id.data, input.data.category, input.data.isForPayee));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
