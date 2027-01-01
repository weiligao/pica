import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { changeProperty, removeProperty } from "@/server/properties";
import { propertyDetails } from "@/server/property-input";

type Context = { params: Promise<{ id: string }> };

/**
 * PATCH /api/properties/:id: changes its name, kind, country and address. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such property
 */
export const PATCH = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = propertyDetails.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await changeProperty(user.id, id.data, input.data))
    ? json({})
    : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/properties/:id: deletes it with its values and shares; its mortgages stay. For everybody in the family.
 *
 * @error 404 - there is no such property
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeProperty(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
