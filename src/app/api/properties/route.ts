import { forUser, json } from "@/server/auth/http";
import { convertibleCurrencies } from "@/server/currencies";
import { addProperty } from "@/server/properties";
import { chosenShares, pastDay, propertyDetails } from "@/server/property-input";
import { z } from "zod";

const body = propertyDetails.extend({
  currency: z.string().regex(/^[A-Z]{3}$/),
  firstDay: pastDay,
  shares: chosenShares,
});

/**
 * POST /api/properties: adds a property and who owns it since which day. For everybody in the family.
 *
 * @success 200 - its `id`
 * @error 400 - the input is wrong, somebody in it doesn't exist, or Pica has no exchange rate for the currency
 */
export const POST = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success || !(await convertibleCurrencies()).includes(input.data.currency)) {
    return json({ error: "invalid" }, 400);
  }
  const added = await addProperty(user.id, input.data);
  return added === "unknown_owner" ? json({ error: added }, 400) : json(added);
});
