import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { assignPayment } from "@/server/property-payments";

const body = z.strictObject({ property: z.uuid().nullable(), isForPayee: z.boolean() });

/**
 * PATCH /api/payments/:id/property: assigns a payment, or all with its payee, to a property, or to none with null. For
 * everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such payment or property, or the payment has no payee
 */
export const PATCH = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isSaved = id.success && (await assignPayment(user.id, id.data, input.data.property, input.data.isForPayee));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
