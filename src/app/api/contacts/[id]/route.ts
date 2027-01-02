import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { contactDetails } from "@/server/contact-input";
import { changeContact, removeContact } from "@/server/contacts";

type Context = { params: Promise<{ id: string }> };

/**
 * PATCH /api/contacts/:id: changes role, name, phone and e-mail. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such contact
 */
export const PATCH = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = contactDetails.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await changeContact(user.id, id.data, input.data))
    ? json({})
    : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/contacts/:id: deletes it. For everybody in the family.
 *
 * @error 404 - there is no such contact
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeContact(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
