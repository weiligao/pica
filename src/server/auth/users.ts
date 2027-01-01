import "server-only";
import { and, asc, count, eq, gt, sql } from "drizzle-orm";
import { inTransaction, withDb, type Db } from "@/server/db/client";
import { invitations, passkeys, sessions, users, type Purpose } from "@/server/db/schema";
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

/** Whether somebody in the family is called that already: a second one could pass for them. */
const isTaken = async (db: Db, name: string) =>
  (await db.$count(users, eq(sql`lower(${users.name})`, name.toLowerCase()))) > 0;
export const isNameTaken = (name: string) => withDb((db) => isTaken(db, name));

/** Somebody who had the owner's browser for a moment may have made invitations. */
async function endInvitations(db: Db, userId: string) {
  if (await db.$count(users, and(eq(users.id, userId), eq(users.isOwner, true)))) {
    await db.delete(invitations);
  }
}

/** Signs the person out everywhere but here, and ends the invitations if they are the owner. */
export const signOutOthers = (userId: string, request: WithHeaders): Promise<void> =>
  inTransaction(async (db) => {
    await endOtherSessions(db, userId, request);
    await endInvitations(db, userId);
  });

/** What a new passkey can be for. */
export type NewPasskeyPurpose = Exclude<Purpose, { kind: "login" | "confirm" }>;

type NewPasskey = Omit<typeof passkeys.$inferInsert, "userId" | "createdAt">;

async function addMember(db: Db, userId: string, name: string, isOwner = false): Promise<string> {
  const recoveryCode = newRecoveryCode();
  await db.insert(users).values({ id: userId, name, isOwner, recoveryCodeHash: recoveryCodeHash(recoveryCode) });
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
    return (await userCount(db)) > 0 ? null : addMember(db, purpose.userId, purpose.name, true);
  }
  if (purpose.kind === "join") {
    // One at a time, or two people could take the same name.
    await db.execute(sql`SELECT pg_advisory_xact_lock(1)`);
    if (await isTaken(db, purpose.name)) {
      return null;
    }
    const [used] = await db.delete(invitations).where(isOpen(purpose.tokenHash)).returning();
    return used ? addMember(db, purpose.userId, purpose.name) : null;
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
  await endInvitations(db, purpose.userId);
  return recoveryCode;
}

/** Stores a checked passkey and does what it was created for. `recoveryCode` is only there for who signs in with it. */
export function savePasskey(
  purpose: NewPasskeyPurpose,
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
    await endInvitations(db, userId);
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

/** Everyone who signs in here, and the open invitations. */
export const family = () =>
  withDb(async (db) => ({
    members: await db
      .select({ id: users.id, name: users.name, isOwner: users.isOwner })
      .from(users)
      .orderBy(asc(users.createdAt)),
    invitations: await db
      .select({ id: invitations.id, expiresAt: invitations.expiresAt })
      .from(invitations)
      .where(gt(invitations.expiresAt, new Date()))
      .orderBy(asc(invitations.expiresAt)),
  }));

/**
 * Not the owner, or nobody could manage Pica anymore. Their passkeys and sessions go with them; accounts stay, with the
 * holder open again. False if there is nobody to remove.
 */
export const removeMember = (id: string) =>
  withDb(async (db) => {
    const removed = await db
      .delete(users)
      .where(and(eq(users.id, id), eq(users.isOwner, false)))
      .returning({ id: users.id });
    return removed.length > 0;
  });

/** The token for the link, valid once. */
export async function invite(): Promise<string> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + INVITATION_MS);
  await withDb((db) => db.insert(invitations).values({ tokenHash: hashOf(token), expiresAt }));
  return token;
}

export const withdrawInvitation = (id: string) => withDb((db) => db.delete(invitations).where(eq(invitations.id, id)));
