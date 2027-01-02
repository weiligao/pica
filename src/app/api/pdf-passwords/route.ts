import { z } from "zod";
import { MAX_LABEL_LENGTH, MAX_PASSWORD_LENGTH } from "@/lib/pdf-passwords";
import { forUser, json } from "@/server/auth/http";
import { savePdfPassword } from "@/server/import/pdf-passwords";

const body = z.strictObject({
  label: z.string().trim().min(1).max(MAX_LABEL_LENGTH),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

/**
 * POST /api/pdf-passwords: saves the password of protected PDFs for the import. For everybody in the family.
 *
 * @error 400 - the input is wrong
 * @error 409 - there are too many already, or the installation has no key to encrypt it with
 */
export const POST = forUser(async (user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const outcome = await savePdfPassword(user.id, input.data.label, input.data.password);
  return outcome === "saved" ? json({}) : json({ error: outcome }, 409);
});
