import "server-only";
import { and, eq, gt, lt, ne, or } from "drizzle-orm";
import { withDb, type Db } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";
import { hashOf, newToken } from "./secrets";

/**
 * The browser holds a random token in a cookie that scripts can't read; the database holds only its hash. A session ends
 * 7 days after its last use, 90 days after it began, or at once when somebody signs out.
 */
export const SESSION_COOKIE = "__Host-session";
const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_MS = 7 * DAY_MS;
/** However often it is used, so that a copied cookie doesn't work forever. */
const LONGEST_MS = 90 * DAY_MS;
const longestAgo = () => new Date(Date.now() - LONGEST_MS);

export function sessionCookie(token: string) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    // The database decides when a session ends; 400 days is the most browsers allow.
    maxAge: (400 * DAY_MS) / 1000,
  };
}

/** Returns the token for the cookie. */
export async function createSession(db: Db, userId: string): Promise<string> {
  const token = newToken();
  await db.delete(sessions).where(or(lt(sessions.expiresAt, new Date()), lt(sessions.createdAt, longestAgo())));
  await db.insert(sessions).values({ tokenHash: hashOf(token), userId, expiresAt: new Date(Date.now() + SESSION_MS) });
  return token;
}

/** A request, or a page's `headers()`. */
export type WithHeaders = Pick<Request, "headers">;

export function cookieOf({ headers }: WithHeaders, name: string): string | undefined {
  const pairs = (headers.get("cookie") ?? "").split(";").map((pair) => pair.trim());
  return pairs.find((pair) => pair.startsWith(`${name}=`))?.slice(name.length + 1);
}

export interface SessionUser {
  id: string;
  name: string;
  /** Set Pica up. */
  isOwner: boolean;
}

/** Who is signed in, or null. */
export async function sessionUser(request: WithHeaders): Promise<SessionUser | null> {
  const token = cookieOf(request, SESSION_COOKIE);
  if (!token) {
    return null;
  }
  const tokenHash = hashOf(token);
  return withDb(async (db) => {
    const [found] = await db
      .select({ id: users.id, name: users.name, isOwner: users.isOwner, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          gt(sessions.expiresAt, new Date()),
          gt(sessions.createdAt, longestAgo()),
        ),
      );
    if (!found) {
      return null;
    }
    const { expiresAt, ...user } = found;
    // At most once a day, so that not every page writes.
    if (expiresAt.getTime() < Date.now() + SESSION_MS - DAY_MS) {
      const until = new Date(Date.now() + SESSION_MS);
      await db.update(sessions).set({ expiresAt: until }).where(eq(sessions.tokenHash, tokenHash));
    }
    return user;
  });
}

/** Signs the person out everywhere but in the browser that asks. */
export async function endOtherSessions(db: Db, userId: string, request: WithHeaders): Promise<void> {
  const current = hashOf(cookieOf(request, SESSION_COOKIE) ?? "");
  await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, current)));
}

export async function endSession(request: WithHeaders): Promise<void> {
  const token = cookieOf(request, SESSION_COOKIE);
  if (token) {
    await withDb((db) => db.delete(sessions).where(eq(sessions.tokenHash, hashOf(token))));
  }
}
