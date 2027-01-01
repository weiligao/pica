import { z } from "zod";
import { HOLDING_CLASSES } from "@/lib/holdings";
import { forUser, json } from "@/server/auth/http";
import { setClass } from "@/server/holdings";

const body = z.strictObject({ class: z.enum(HOLDING_CLASSES) });

/**
 * PATCH /api/holdings/:id: sets what a position's security invests in, wherever it is held. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such position, or it has no ISIN
 */
export const PATCH = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = id.success && (await setClass(user.id, id.data, input.data.class));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
