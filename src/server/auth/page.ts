import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sessionUser, type SessionUser } from "./session";
import { isSetUp } from "./users";

/** First thing on every page that isn't public: who is signed in, or off to signing in. */
export async function requireUser(): Promise<SessionUser> {
  return (await sessionUser({ headers: await headers() })) ?? redirect("/login");
}

/** For the pages before signing in: `/setup` until somebody has signed up, never again after. */
export async function requireNobody(page: "setup" | "login" | "join" | "recover"): Promise<void> {
  if (await sessionUser({ headers: await headers() })) {
    redirect("/");
  }
  if ((await isSetUp()) === (page === "setup")) {
    redirect(page === "setup" ? "/login" : "/setup");
  }
}
