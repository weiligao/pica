import { z } from "zod";
import { CATEGORIES } from "@/lib/categories";
import { MAX_SEARCH_LENGTH, OPEN_CATEGORY } from "@/lib/payments";
import { forUser, json } from "@/server/auth/http";
import { findPayments } from "@/server/payments";

const body = z.strictObject({
  filters: z.strictObject({
    text: z.string().max(MAX_SEARCH_LENGTH).optional(),
    accountIds: z.array(z.uuid()).min(1).optional(),
    holders: z.array(z.string()).min(1).optional(),
    firstDay: z.iso.date().optional(),
    lastDay: z.iso.date().optional(),
    direction: z.enum(["in", "out"]).optional(),
    categories: z
      .array(z.enum([...CATEGORIES, OPEN_CATEGORY]))
      .min(1)
      .optional(),
  }),
  after: z.strictObject({ day: z.iso.date(), statementId: z.uuid(), position: z.int32().min(0) }).optional(),
});

/**
 * POST /api/payments: the payments that match, newest first, or those that follow `after`. Not a GET, as what somebody
 * searches for would be in the address, and so in Vercel's logs.
 *
 * @error 400 - the input is wrong
 */
export const POST = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  return input.success
    ? json(await findPayments(user.id, input.data.filters, input.data.after))
    : json({ error: "invalid" }, 400);
});
