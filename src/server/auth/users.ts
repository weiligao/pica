import "server-only";
import { and, asc, count, eq, gt, inArray, sql } from "drizzle-orm";
import { addPersonOf } from "@/server/accounts";
import { inTransaction, withDb, type Db } from "@/server/db/client";
import { groups, invitations, memberships, passkeys, sessions, users, type Purpose } from "@/server/db/schema";
import { hashOf, newRecoveryCode, newToken, recoveryCodeHash } from "./secrets";
import { endOtherSessions, type WithHeaders } from "./session";

const INVITATION_MS = 7 * 24 * 60 * 60 * 1000;

const userCount = async (db: Db) => (await db.select({ value: count() }).from(users))[0]?.value ?? 0;

/** Until somebody has signed up, the first person can, with the setup code. */
export const isSetUp = () => withDb(async (db) => (await userCount(db)) > 0);

const isOpen = (tokenHash: string) => and(eq(invitations.tokenHash, tokenHash), gt(invitations.expiresAt, new Date()));

export const isInvited = (token: string) =>
  withDb(async (db) => (await db.$count(invitations, isOpen(hashOf(token)))) > 0);

export async function userWithRecoveryCode(
  code: string,
): Promise<{ id: string; name: string; codeHash: string } | null> {
  const codeHash = recoveryCodeHash(code);
  const [user] = await withDb((db) =>
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.recoveryCodeHash, codeHash)),
  );
  return user ? { ...user, codeHash } : null;
}

type NewPasskey = Omit<typeof passkeys.$inferInsert, "userId" | "createdAt">;

async function addMember(db: Db, userId: string, name: string, groupId: string): Promise<string> {
  const recoveryCode = newRecoveryCode();
  await db.insert(users).values({ id: userId, name, recoveryCodeHash: recoveryCodeHash(recoveryCode) });
  await db.insert(memberships).values({ userId, groupId });
  await addPersonOf(db, userId);
  return recoveryCode;
}

/** The new recovery code, or null if the way in was used up in the meantime. */
async function enter(
  db: Db,
  purpose: Extract<Purpose, { kind: "setup" | "join" | "recover" }>,
): Promise<string | null> {
  if (purpose.kind === "setup") {
    // One at a time, or two people could both be the first.
    await db.execute(sql`SELECT pg_advisory_xact_lock(1)`);
    const [group] = (await userCount(db)) > 0 ? [] : await db.insert(groups).values({}).returning();
    return group ? addMember(db, purpose.userId, purpose.name, group.id) : null;
  }
  if (purpose.kind === "join") {
    const [used] = await db.delete(invitations).where(isOpen(purpose.tokenHash)).returning();
    return used ? addMember(db, purpose.userId, purpose.name, used.groupId) : null;
  }
  const recoveryCode = newRecoveryCode();
  const recovered = await db
    .update(users)
    .set({ recoveryCodeHash: recoveryCodeHash(recoveryCode) })
    .where(and(eq(users.id, purpose.userId), eq(users.recoveryCodeHash, purpose.codeHash)))
    .returning({ id: users.id });
  if (recovered.length === 0) {
    return null;
  }
  // Whoever has the lost device must not get back in.
  await db.delete(passkeys).where(eq(passkeys.userId, purpose.userId));
  await db.delete(sessions).where(eq(sessions.userId, purpose.userId));
  return recoveryCode;
}

/** Stores a checked passkey and does what it was created for. `recoveryCode` is only there for who signs in with it. */
export function savePasskey(
  purpose: Exclude<Purpose, { kind: "login" }>,
  passkey: NewPasskey,
): Promise<{ recoveryCode?: string } | null> {
  return inTransaction(async (db) => {
    const recoveryCode = purpose.kind === "add" ? undefined : await enter(db, purpose);
    if (recoveryCode === null) {
      return null;
    }
    await db.insert(passkeys).values({ ...passkey, userId: purpose.userId });
    return { recoveryCode };
  });
}

export const passkeyById = (id: string) =>
  withDb(async (db) => (await db.select().from(passkeys).where(eq(passkeys.id, id)))[0] ?? null);

export const passkeysOf = (userId: string) =>
  withDb((db) =>
    db
      .select({ id: passkeys.id, createdAt: passkeys.createdAt })
      .from(passkeys)
      .where(eq(passkeys.userId, userId))
      .orderBy(asc(passkeys.createdAt)),
  );

/** The last one stays, or the person is locked out. Ends all other sessions: the removed one may be a lost device's. */
export function removePasskey(
  userId: string,
  id: string,
  request: WithHeaders,
): Promise<"removed" | "last" | "not_found"> {
  return inTransaction(async (db) => {
    // Locked, so that two requests can't each remove what the other counts on.
    const own = await db.select({ id: passkeys.id }).from(passkeys).where(eq(passkeys.userId, userId)).for("update");
    if (!own.some((passkey) => passkey.id === id)) {
      return "not_found";
    }
    if (own.length === 1) {
      return "last";
    }
    await db.delete(passkeys).where(eq(passkeys.id, id));
    await endOtherSessions(db, userId, request);
    return "removed";
  });
}

/** The old code ends. */
export async function replaceRecoveryCode(userId: string): Promise<string> {
  const code = newRecoveryCode();
  await withDb((db) =>
    db
      .update(users)
      .set({ recoveryCodeHash: recoveryCodeHash(code) })
      .where(eq(users.id, userId)),
  );
  return code;
}

const groupsOf = (db: Db, userId: string) =>
  db.select({ id: memberships.groupId }).from(memberships).where(eq(memberships.userId, userId));

/** The people a person shares a group with, themselves included, and the group's open invitations. */
export function groupOf(userId: string) {
  return withDb(async (db) => ({
    members: await db
      .selectDistinct({ id: users.id, name: users.name, createdAt: users.createdAt })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(inArray(memberships.groupId, groupsOf(db, userId)))
      .orderBy(asc(users.createdAt)),
    invitations: await db
      .select({ id: invitations.id, expiresAt: invitations.expiresAt })
      .from(invitations)
      .where(and(inArray(invitations.groupId, groupsOf(db, userId)), gt(invitations.expiresAt, new Date())))
      .orderBy(asc(invitations.expiresAt)),
  }));
}

/** The token for the link, valid once. */
export function invite(userId: string): Promise<string> {
  return withDb(async (db) => {
    const token = newToken();
    const [group] = await groupsOf(db, userId);
    if (!group) {
      throw new Error("Not in a group");
    }
    const expiresAt = new Date(Date.now() + INVITATION_MS);
    await db.insert(invitations).values({ tokenHash: hashOf(token), groupId: group.id, expiresAt });
    return token;
  });
}

export const withdrawInvitation = (userId: string, id: string) =>
  withDb((db) =>
    db.delete(invitations).where(and(eq(invitations.id, id), inArray(invitations.groupId, groupsOf(db, userId)))),
  );
