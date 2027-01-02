import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { contactDetails } from "@/server/contact-input";
import { addContact } from "@/server/contacts";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/properties/:id/contacts: adds whom to reach about it. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such property
 * @error 409 - it has too many
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = contactDetails.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const result = id.success ? await addContact(user.id, id.data, input.data) : "not_found";
  return result === "added" ? json({}) : json({ error: result }, result === "too_many" ? 409 : 404);
});
