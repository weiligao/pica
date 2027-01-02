import { z } from "zod";
import { AMOUNT_FORMAT } from "@/lib/import/amounts";
import { FIRST_YEAR, swissToday } from "@/lib/properties";
import { forUser, json } from "@/server/auth/http";
import { removeYear, setYear } from "@/server/properties";

type Context = { params: Promise<{ id: string }> };
const figure = z.string().regex(AMOUNT_FORMAT).regex(/^\d/).nullable();
const body = z
  .strictObject({
    year: z
      .int()
      .min(FIRST_YEAR)
      .refine((year) => year <= Number(swissToday().slice(0, 4))),
    additionalCosts: figure,
    fundPaid: figure,
    fundBalance: figure,
    taxValue: figure,
    rentalValue: figure,
  })
  .refine(({ year: _year, ...figures }) => Object.values(figures).some((amount) => amount !== null));
const which = z.strictObject({ year: z.int().min(FIRST_YEAR).max(9999) });

/**
 * POST /api/properties/:id/years: what the manager's statement and the tax office's letters say about a year. Replaces that year. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such property
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await setYear(user.id, id.data, input.data)) ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/properties/:id/years: deletes the figures of a year. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there are none
 */
export const DELETE = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = which.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await removeYear(user.id, id.data, input.data.year))
    ? json({})
    : json({ error: "not_found" }, 404);
});
