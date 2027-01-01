import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { startConfirmation } from "@/server/auth/passkeys";
import { CONFIRMED_STEPS } from "@/server/db/schema";

const body = z.object({ step: z.enum(CONFIRMED_STEPS) });

/**
 * POST /api/profile/confirm: asks the signed-in person for one of their passkeys again, for one sensitive step. The
 * step's own route takes the answer.
 *
 * @success 200 - PublicKeyCredentialRequestOptionsJSON
 * @error 400 - there is no such step
 */
export const POST = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const { options, cookie } = await startConfirmation(request, user.id, input.data.step);
  const response = json(options);
  response.cookies.set(cookie);
  return response;
});
