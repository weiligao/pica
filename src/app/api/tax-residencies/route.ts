import { z } from "zod";
import { FIRST_YEAR, PROPERTY_COUNTRIES } from "@/lib/properties";
import { CANTONS } from "@/lib/taxes";
import { forUser, json } from "@/server/auth/http";
import { pastDay } from "@/server/property-input";
import { saveResidency } from "@/server/taxes";

const body = z
  .strictObject({
    person: z.string().min(1).max(100),
    firstDay: pastDay.refine((day) => day >= `${FIRST_YEAR}-01-01`),
    country: z.enum(PROPERTY_COUNTRIES),
    canton: z.enum(CANTONS).nullable(),
    hasOtherHome: z.boolean(),
  })
  .refine(({ country, canton }) => (country === "CH") === (canton !== null));

/**
 * POST /api/tax-residencies: where somebody lives for taxes from a day on. Replaces what was there for the same day. For
 * everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such person
 */
export const POST = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const { person, ...residency } = input.data;
  return (await saveResidency(user.id, person, residency)) ? json({}) : json({ error: "not_found" }, 404);
});
