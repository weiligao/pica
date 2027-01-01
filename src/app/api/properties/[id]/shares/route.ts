import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { removeShares, setShares } from "@/server/properties";
import { chosenShares, pastDay } from "@/server/property-input";

type Context = { params: Promise<{ id: string }> };
const body = z.strictObject({ firstDay: pastDay, shares: chosenShares });
const which = z.strictObject({ firstDay: z.iso.date() });

/**
 * POST /api/properties/:id/shares: who owns how much from a day on. Replaces what was there for the same day. For
 * everybody in the family.
 *
 * @error 400 - the input is wrong, or somebody in it doesn't exist
 * @error 404 - there is no such property
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const result = id.success && (await setShares(user.id, id.data, input.data.firstDay, input.data.shares));
  if (result === "unknown_owner") {
    return json({ error: result }, 400);
  }
  return result ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/properties/:id/shares: deletes the shares from a day on, unless there are no others. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there are none for this day, or no others
 */
export const DELETE = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = which.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await removeShares(user.id, id.data, input.data.firstDay))
    ? json({})
    : json({ error: "not_found" }, 404);
});
