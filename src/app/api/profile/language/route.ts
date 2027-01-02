import { z } from "zod";
import { LOCALE_COOKIE, LOCALES } from "@/lib/i18n/locale";
import { forUser, json } from "@/server/auth/http";

const body = z.strictObject({ language: z.enum(LOCALES) });

/**
 * POST /api/profile/language: chooses the language of this browser's pages.
 *
 * In a cookie, not with the person: next.config.ts has to know it before anything asks the database, also on the
 * pages before signing in.
 *
 * @success 200 - the cookie is set
 * @error 400 - the input is wrong
 */
export const POST = forUser(async (_user, request) => {
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: "invalid" }, 400);
  }
  const response = json({});
  response.cookies.set({
    name: LOCALE_COOKIE,
    value: input.data.language,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    // The most browsers allow.
    maxAge: 400 * 24 * 60 * 60,
  });
  return response;
});
