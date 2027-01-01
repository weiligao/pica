import { forUser, json } from "@/server/auth/http";
import { addTenancy } from "@/server/tenancies";
import { newTenancy } from "@/server/tenancy-input";

/**
 * POST /api/tenancies: adds who rents one or several properties, with the first rent of each. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such property, or they have several currencies
 */
export const POST = forUser(async (user, request) => {
  const input = newTenancy.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return (await addTenancy(user.id, input.data)) ? json({}) : json({ error: "not_found" }, 404);
});
