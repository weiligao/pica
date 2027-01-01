import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { removeDeposit, setDeposit } from "@/server/tenancies";
import { depositInput } from "@/server/tenancy-input";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/tenancies/:id/deposit: what is known of its deposit. Replaces what was there. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 404 - there is no such tenancy
 */
export const POST = forUser<Context>(async (user, request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  const input = depositInput.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  return id.success && (await setDeposit(user.id, id.data, input.data)) ? json({}) : json({ error: "not_found" }, 404);
});

/**
 * DELETE /api/tenancies/:id/deposit: deletes what is known of its deposit. For everybody in the family.
 *
 * @error 404 - there is none
 */
export const DELETE = forUser<Context>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  return id.success && (await removeDeposit(user.id, id.data)) ? json({}) : json({ error: "not_found" }, 404);
});
