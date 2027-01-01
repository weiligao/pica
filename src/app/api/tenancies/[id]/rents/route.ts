import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { removeRents, setRents } from "@/server/tenancies";
import { chosenRents } from "@/server/tenancy-input";

type Context = { params: Promise<{ id: string }> };
const body = z.strictObject({ firstDay: z.iso.date(), rents: chosenRents });
const which = z.strictObject({ firstDay: z.iso.date() });

/**
 * POST /api/tenancies/:id/rents: what it pays from a day on. Replaces the rents of that day. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such tenancy or property, or they have several currencies
 * @error 409 - the tenancy doesn't run on that day
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const { firstDay, rents } = input.data;
  const result = id.success ? await setRents(user.id, id.data, firstDay, rents) : "not_found";
  return result === "saved" ? json({}) : json({ error: result }, result === "outside" ? 409 : 404);
});

/**
 * DELETE /api/tenancies/:id/rents: deletes the rents from a day on, so that the earlier ones count again. For everybody
 * in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there are none, or they are the first
 */
export const DELETE = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = which.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await removeRents(user.id, id.data, input.data.firstDay))
    ? json({})
    : json({ error: "not_found" }, 404);
});
