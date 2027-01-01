import { z } from "zod";
import { AMOUNT_FORMAT, toCents } from "@/lib/import/amounts";
import { MAX_PARTS } from "@/lib/rent";
import { forUser, json } from "@/server/auth/http";
import { assignPayment } from "@/server/property-payments";

const part = z.strictObject({
  propertyId: z.uuid(),
  weight: z
    .string()
    .regex(AMOUNT_FORMAT, { abort: true })
    .refine((weight) => toCents(weight) > BigInt(0)),
});
const body = z.strictObject({
  parts: z
    .array(part)
    .max(MAX_PARTS)
    .refine((parts) => new Set(parts.map(({ propertyId }) => propertyId)).size === parts.length),
  isForPayee: z.boolean(),
});

/**
 * PATCH /api/payments/:id/property: assigns a payment, or all with its payee, to properties, divided by their weights, or
 * to none without any part. For everybody in the family.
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
  const isSaved = id.success && (await assignPayment(user.id, id.data, input.data.parts, input.data.isForPayee));
  return isSaved ? json({}) : json({ error: "not_found" }, 404);
});
