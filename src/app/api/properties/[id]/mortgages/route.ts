import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { assignMortgage, unassignMortgage } from "@/server/properties";

type Context = { params: Promise<{ id: string }> };
const body = z.strictObject({ account: z.uuid() });

/**
 * POST /api/properties/:id/mortgages: assigns a mortgage to a property, next to those it is already for. For everybody
 * in the family.
 *
 * @error 400 - the input is wrong, the account is no mortgage, or it is for a property with another currency
 * @error 404 - there is no such property
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const result = id.success ? await assignMortgage(user.id, id.data, input.data.account) : "not_found";
  return result === "saved" ? json({}) : json({ error: result }, result === "not_found" ? 404 : 400);
});

/**
 * DELETE /api/properties/:id/mortgages: a mortgage is no longer for this property. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - it wasn't
 */
export const DELETE = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await unassignMortgage(user.id, id.data, input.data.account))
    ? json({})
    : json({ error: "not_found" }, 404);
});
