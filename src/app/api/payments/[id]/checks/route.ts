import { z } from "zod";
import { SUSPICIONS } from "@/lib/suspicious";
import { forUser, json } from "@/server/auth/http";
import { notePayment } from "@/server/suspicious";

const body = z.strictObject({ kinds: z.array(z.enum(SUSPICIONS)).min(1).max(SUSPICIONS.length) });

/**
 * POST /api/payments/:id/checks: notes that a payment that stood out is in order, for the reasons given. For everybody
 * in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such payment
 */
export const POST = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = id.success && (await notePayment(user.id, id.data, input.data.kinds));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
