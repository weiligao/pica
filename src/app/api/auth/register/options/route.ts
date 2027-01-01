import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import type { NextResponse } from "next/server";
import { z } from "zod";
import { guard, json } from "@/server/auth/http";
import { isConfirmed, startRegistration } from "@/server/auth/passkeys";
import { hashOf, isSame, newToken } from "@/server/auth/secrets";
import { sessionUser } from "@/server/auth/session";
import { isInvited, isNameTaken, isSetUp, userWithRecoveryCode, type NewPasskeyPurpose } from "@/server/auth/users";

const name = z.string().trim().min(1).max(40);
const secret = z.string().min(1).max(200);
const body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("setup"), code: secret, name }),
  z.object({ kind: z.literal("join"), token: secret, name }),
  z.object({ kind: z.literal("recover"), code: secret }),
  // The passkey's answer to /api/profile/confirm.
  z.object({ kind: z.literal("add"), confirmation: z.looseObject({ id: z.string() }) }),
]);

type Allowed = { purpose: NewPasskeyPurpose; name: string } | null;

async function allow(input: z.infer<typeof body>, request: Request): Promise<Allowed> {
  switch (input.kind) {
    case "setup": {
      const code = process.env.SETUP_CODE;
      const isAllowed = code !== undefined && code !== "" && isSame(input.code.trim(), code) && !(await isSetUp());
      return isAllowed ? { purpose: { kind: "setup", userId: newToken(), name: input.name }, name: input.name } : null;
    }
    case "join":
      return (await isInvited(input.token))
        ? {
            purpose: { kind: "join", userId: newToken(), name: input.name, tokenHash: hashOf(input.token) },
            name: input.name,
          }
        : null;
    case "recover": {
      const user = await userWithRecoveryCode(input.code);
      return user && { purpose: { kind: "recover", userId: user.id, codeHash: user.codeHash }, name: user.name };
    }
    case "add": {
      const user = await sessionUser(request);
      const confirmation = input.confirmation as unknown as AuthenticationResponseJSON;
      return user && (await isConfirmed(request, confirmation, user.id, "add_passkey"))
        ? { purpose: { kind: "add", userId: user.id }, name: user.name }
        : null;
    }
  }
}

/**
 * POST /api/auth/register/options: starts creating a passkey, for the first person, with an invitation or a recovery
 * code, or one more while signed in and confirmed with an existing one.
 *
 * @success 200 - PublicKeyCredentialCreationOptionsJSON
 * @error 400 - the input is incomplete
 * @error 403 - the code or link is wrong, used or expired, or the existing passkey didn't confirm
 * @error 409 - with a valid invitation: somebody has this name already
 */
export async function POST(request: Request): Promise<NextResponse> {
  const blocked = await guard(request);
  if (blocked) {
    return blocked;
  }
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const allowed = await allow(input.data, request);
  if (!allowed) {
    return json({ error: "refused" }, 403);
  }
  if (allowed.purpose.kind === "join" && (await isNameTaken(allowed.name))) {
    return json({ error: "name_taken" }, 409);
  }
  const { options, cookie } = await startRegistration(request, allowed.purpose, allowed.name);
  const response = json(options);
  response.cookies.set(cookie);
  return response;
}
