import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { changeTenancy, removeTenancy } from "@/server/tenancies";
import { tenancyDetails } from "@/server/tenancy-input";

type Context = { params: Promise<{ id: string }> };

/**
 * PATCH /api/tenancies/:id: changes the tenant's name and contact, and its first and last day. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such tenancy
 * @error 409 - a later rent starts on or before the new first day, or after the last one
 */
export const PATCH = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = tenancyDetails.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const result = id.success ? await changeTenancy(user.id, id.data, input.data) : "not_found";
  return result === "changed" ? json({}) : json({ error: result }, result === "later_rent" ? 409 : 404);
});

/**
 * DELETE /api/tenancies/:id: deletes it with its rents and deposit. For everybody in the family.
 *
 * @error 404 - there is no such tenancy
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeTenancy(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
