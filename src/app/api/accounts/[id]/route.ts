import { z } from "zod";
import { ACCOUNT_TYPES, MAX_NAME_LENGTH } from "@/lib/accounts";
import { changeAccount } from "@/server/accounts";
import { forUser, json } from "@/server/auth/http";

const body = z.strictObject({
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH).nullable().optional(),
  type: z.enum(ACCOUNT_TYPES).optional(),
  holder: z.string().min(1).max(100).nullable().optional(),
});

/**
 * PATCH /api/accounts/:id: changes what is sent about an account.
 *
 * @success 200 - it is saved
 * @error 400 - the input is wrong
 * @error 403 - somebody else imported the account, or the holder doesn't exist
 * @error 404 - there is no such account
 */
export const PATCH = forUser<{ params: Promise<{ id: string }> }>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) {
    return json({ error: "not_found" }, 404);
  }
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const result = await changeAccount(user.id, id.data, input.data);
  if (result !== "saved") {
    return json({ error: result }, { not_found: 404, not_allowed: 403 }[result]);
  }
  return json({});
});
