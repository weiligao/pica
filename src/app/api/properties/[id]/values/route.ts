import { z } from "zod";
import { AMOUNT_FORMAT, toCents } from "@/lib/import/amounts";
import { VALUE_SOURCES } from "@/lib/properties";
import { forUser, json } from "@/server/auth/http";
import { removeValue, setValue } from "@/server/properties";
import { pastDay } from "@/server/property-input";

type Context = { params: Promise<{ id: string }> };
const body = z.strictObject({
  day: pastDay,
  value: z
    .string()
    .regex(AMOUNT_FORMAT, { abort: true })
    .refine((value) => toCents(value) > BigInt(0)),
  source: z.enum(VALUE_SOURCES),
});
const which = z.strictObject({ day: z.iso.date() });

/**
 * POST /api/properties/:id/values: what it was worth on a day. Replaces the value of the same day. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such property
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await setValue(user.id, id.data, input.data)) ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/properties/:id/values: deletes the value of a day. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is none
 */
export const DELETE = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = which.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await removeValue(user.id, id.data, input.data.day))
    ? json({})
    : json({ error: "not_found" }, 404);
});
