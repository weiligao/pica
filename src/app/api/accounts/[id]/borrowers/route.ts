import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { setBorrowers } from "@/server/properties";
import { chosenPerson } from "@/server/property-input";

const body = z.strictObject({
  people: z
    .array(z.strictObject({ name: z.string().min(1).max(200), owner: chosenPerson }))
    .min(1)
    .max(20)
    .refine((people) => new Set(people.map(({ name }) => name)).size === people.length),
});

/**
 * POST /api/accounts/:id/borrowers: who the names printed for a loan are. For everybody in the family.
 *
 * @error 400 - the input is wrong, or somebody in it doesn't exist
 * @error 404 - there is no such account
 */
export const POST = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const result = id.success && (await setBorrowers(user.id, id.data, input.data.people));
  if (result === "unknown_owner") {
    return json({ error: result }, 400);
  }
  return result ? json({}) : json({ error: "not_found" }, 404);
});
