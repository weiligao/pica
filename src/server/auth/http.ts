import "server-only";
import { NextResponse } from "next/server";
import { isUnderRateLimit } from "./rate-limit";
import { sessionUser, type SessionUser } from "./session";

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export const originOf = (request: Request) => new URL(request.url).origin;

/**
 * The checks for every request that signs in or changes something: it comes from this app's own pages (browsers send
 * `Origin` with every POST, PATCH and DELETE), and not too often. Returns the answer to send instead, or null.
 */
export async function guard(request: Request): Promise<NextResponse | null> {
  if (request.headers.get("origin") !== originOf(request)) {
    return json({ error: "forbidden" }, 403);
  }
  return (await isUnderRateLimit(request)) ? null : json({ error: "too_many" }, 429);
}

/** A route for signed-in people only, with the checks above. */
export function forUser<Context>(
  route: (user: SessionUser, request: Request, context: Context) => Promise<NextResponse>,
) {
  return async (request: Request, context: Context) => {
    const blocked = await guard(request);
    if (blocked) {
      return blocked;
    }
    const user = await sessionUser(request);
    return user ? route(user, request, context) : json({ error: "signed_out" }, 401);
  };
}

/** A route for the owner only. */
export const forOwner = <Context>(
  route: (user: SessionUser, request: Request, context: Context) => Promise<NextResponse>,
) =>
  forUser<Context>((user, request, context) =>
    user.isOwner ? route(user, request, context) : Promise.resolve(json({ error: "not_allowed" }, 403)),
  );

/**
 * A route that only tells the owner something, like a page: browsers send no `Origin` with a GET, and a page that asks
 * again and again must not use up the limit for signing in.
 */
export const forOwnerToRead = (route: (user: SessionUser) => Promise<NextResponse>) => async (request: Request) => {
  const user = await sessionUser(request);
  if (!user) {
    return json({ error: "signed_out" }, 401);
  }
  return user.isOwner ? route(user) : json({ error: "not_allowed" }, 403);
};

/** `__Host-` cookies are only replaced by a secure one with the same path, so `cookies.delete` doesn't work. */
export function clearCookie(response: NextResponse, name: string): NextResponse {
  response.cookies.set({ name, value: "", httpOnly: true, secure: true, path: "/", maxAge: 0 });
  return response;
}
