import { z } from "zod";
import { ALERT_SIDES } from "@/lib/balance-alerts";
import { forUser, json } from "@/server/auth/http";
import { addBalanceAlert } from "@/server/balance-alerts";

const body = z.strictObject({
  accountId: z.uuid(),
  side: z.enum(ALERT_SIDES),
  /** Below zero for an account in the minus, such as a card. */
  amount: z.string().regex(/^-?\d{1,12}(\.\d{1,2})?$/),
});

/**
 * POST /api/balance-alerts: points an account out once its balance is below or above an amount. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such account
 */
export const POST = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const { accountId, side, amount } = input.data;
  return (await addBalanceAlert(user.id, accountId, side, amount)) ? json({}) : json({ error: "not_found" }, 404);
});
