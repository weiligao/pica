import { z } from "zod";
import { ACCOUNT_TYPES, MAX_NAME_LENGTH, VISIBILITIES } from "@/lib/accounts";
import { accountsFor, changeAccount } from "@/server/accounts";
import { forUser, json } from "@/server/auth/http";

const body = z.strictObject({
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH).nullable().optional(),
  type: z.enum(ACCOUNT_TYPES).optional(),
  visibility: z.enum(VISIBILITIES).optional(),
  holders: z.array(z.uuid()).min(1).max(50).optional(),
});

/**
 * PATCH /api/accounts/:id: changes what is sent about an account.
 *
 * @success 200 - { isVisible }: false for who gave up a private account and can't see it anymore
 * @error 400 - the input is wrong
 * @error 403 - they may not switch between shared and private, or don't know a holder
 * @error 404 - there is no such account, or they can't see it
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
  return json({ isVisible: (await accountsFor(user.id)).some((account) => account.id === id.data) });
});
