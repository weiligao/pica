import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { noteBalance, removeBalanceAlert } from "@/server/balance-alerts";

interface Context {
  params: Promise<{ id: string }>;
}
const body = z.strictObject({ seenDay: z.iso.date() });

/**
 * PATCH /api/balance-alerts/:id: notes that the balance of a day is in order, until a later one. For everybody in the
 * family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such alert
 */
export const PATCH = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const isNoted = id.success && (await noteBalance(user.id, id.data, input.data.seenDay));
  return isNoted ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/balance-alerts/:id: removes an alert. For everybody in the family.
 *
 * @error 404 - there is no such alert
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeBalanceAlert(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
