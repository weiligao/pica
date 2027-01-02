import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { addAbsence } from "@/server/import/review";

const body = z
  .strictObject({ firstDay: z.iso.date(), lastDay: z.iso.date().nullable() })
  .refine(({ firstDay, lastDay }) => lastDay === null || firstDay <= lastDay);

/**
 * POST /api/accounts/:id/absences: notes that the bank has no statement for these days, or that none will come anymore
 * (`lastDay` null). For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such account
 */
export const POST = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await addAbsence(user.id, id.data, input.data)) ? json({}) : json({ error: "not_found" }, 404);
});
