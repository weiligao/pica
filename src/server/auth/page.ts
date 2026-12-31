import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { localePath, type Locale } from "@/lib/i18n/locale";
import { sessionUser, type SessionUser } from "./session";
import { isSetUp } from "./users";

/** First thing on every page that isn't public: who is signed in, or off to signing in. */
export async function requireUser(locale: Locale): Promise<SessionUser> {
  return (await sessionUser({ headers: await headers() })) ?? redirect(localePath(locale, "/login"));
}

/** For the pages before signing in: `/setup` until somebody has signed up, never again after. */
export async function requireNobody(locale: Locale, page: "setup" | "login" | "join" | "recover"): Promise<void> {
  if (await sessionUser({ headers: await headers() })) {
    redirect(localePath(locale, "/"));
  }
  if ((await isSetUp()) === (page === "setup")) {
    redirect(localePath(locale, page === "setup" ? "/login" : "/setup"));
  }
}
