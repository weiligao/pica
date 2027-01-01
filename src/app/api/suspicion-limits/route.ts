import { z } from "zod";
import { LIMITS, type LimitName } from "@/lib/suspicious";
import { forUser, json } from "@/server/auth/http";
import { saveSuspicionLimits } from "@/server/suspicious";

const limit = (name: LimitName) => z.int().min(LIMITS[name].min).max(LIMITS[name].max);
const body = z.strictObject({
  twice_from: limit("twice_from"),
  twice_within: limit("twice_within"),
  high_times: limit("high_times"),
  high_by: limit("high_by"),
  unknown_from: limit("unknown_from"),
  overdue_after: limit("overdue_after"),
} satisfies Record<LimitName, z.ZodType>);

/**
 * PATCH /api/suspicion-limits: from when on a payment stands out, all limits at once, for the whole family. For
 * everybody in it.
 *
 * @error 400 - the input is wrong
 */
export const PATCH = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  await saveSuspicionLimits(user.id, input.data);
  return json({});
});
