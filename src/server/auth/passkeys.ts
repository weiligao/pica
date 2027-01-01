import "server-only";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { and, eq, gt, lt } from "drizzle-orm";
import { inTransaction, withDb, type Db } from "@/server/db/client";
import { ceremonies, passkeys, type ConfirmedStep, type Purpose } from "@/server/db/schema";
import { originOf } from "./http";
import { hashOf, newToken } from "./secrets";
import { cookieOf, createSession } from "./session";
import { passkeyById, passkeysOf, savePasskey, type NewPasskeyPurpose } from "./users";

/**
 * Passkeys (WebAuthn). The browser offers the ones it has for this address, so there is no username to type. Each use
 * gets a one-time challenge, stored for 5 minutes under a random ID that the browser holds in a cookie. The device must
 * check who holds it (fingerprint, face or PIN): having it isn't enough to see a family's finances.
 */
export const CEREMONY_COOKIE = "__Host-passkey";
const CEREMONY_MS = 5 * 60 * 1000;

const relyingParty = (request: Request) => ({
  expectedOrigin: originOf(request),
  expectedRPID: new URL(request.url).hostname,
});

/** Returns the cookie to set. */
async function begin(challenge: string, purpose: Purpose) {
  const id = newToken();
  await withDb(async (db) => {
    await db.delete(ceremonies).where(lt(ceremonies.expiresAt, new Date()));
    const expiresAt = new Date(Date.now() + CEREMONY_MS);
    await db.insert(ceremonies).values({ idHash: hashOf(id), challenge, purpose, expiresAt });
  });
  return {
    name: CEREMONY_COOKIE,
    value: id,
    httpOnly: true,
    secure: true,
    sameSite: "strict" as const,
    path: "/",
    maxAge: CEREMONY_MS / 1000,
  };
}

/** Taken out of the database, so that it counts only once, whatever comes of it. */
async function take(id: string | undefined) {
  if (!id) {
    return null;
  }
  const [ceremony] = await withDb((db) =>
    db
      .delete(ceremonies)
      .where(and(eq(ceremonies.idHash, hashOf(id)), gt(ceremonies.expiresAt, new Date())))
      .returning(),
  );
  return ceremony ?? null;
}

/** `purpose` must already be allowed; it is checked once more when the passkey is saved. */
export async function startRegistration(request: Request, purpose: NewPasskeyPurpose, name: string) {
  const existing = purpose.kind === "add" ? await passkeysOf(purpose.userId) : [];
  const options = await generateRegistrationOptions({
    rpName: "Pica",
    rpID: relyingParty(request).expectedRPID,
    userID: new TextEncoder().encode(purpose.userId),
    // What the device lists the passkey under.
    userName: name,
    attestationType: "none",
    excludeCredentials: existing.map(({ id }) => ({ id })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  return { options, cookie: await begin(options.challenge, purpose) };
}

/** Null if anything about it is wrong. `token` starts a session, except for a passkey added while signed in. */
export async function finishRegistration(
  request: Request,
  ceremonyId: string | undefined,
  response: RegistrationResponseJSON,
  signedInId: string | undefined,
): Promise<{ recoveryCode?: string; token?: string } | null> {
  const ceremony = await take(ceremonyId);
  if (!ceremony || ceremony.purpose.kind === "login" || ceremony.purpose.kind === "confirm") {
    return null;
  }
  const { purpose, challenge } = ceremony;
  if (purpose.kind === "add" && purpose.userId !== signedInId) {
    return null;
  }
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    ...relyingParty(request),
    requireUserVerification: true,
  }).catch(() => null);
  if (!result?.verified) {
    return null;
  }
  const { credential } = result.registrationInfo;
  const saved = await savePasskey(purpose, {
    id: credential.id,
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: credential.transports ?? [],
  });
  if (!saved || purpose.kind === "add") {
    return saved;
  }
  return { ...saved, token: await withDb((db) => createSession(db, purpose.userId)) };
}

export async function startSignIn(request: Request) {
  const options = await generateAuthenticationOptions({
    rpID: relyingParty(request).expectedRPID,
    userVerification: "required",
  });
  return { options, cookie: await begin(options.challenge, { kind: "login" }) };
}

/** For somebody signed in: only their own passkeys can answer. */
export async function startConfirmation(request: Request, userId: string, step: ConfirmedStep) {
  const options = await generateAuthenticationOptions({
    rpID: relyingParty(request).expectedRPID,
    userVerification: "required",
    allowCredentials: (await passkeysOf(userId)).map(({ id }) => ({ id })),
  });
  return { options, cookie: await begin(options.challenge, { kind: "confirm", userId, step }) };
}

/**
 * Does `step` for whose passkey answered; null if anything about it is wrong. `isExpected` says whether it was asked for
 * this.
 */
async function withVerified<T>(
  request: Request,
  response: AuthenticationResponseJSON,
  isExpected: (purpose: Purpose) => boolean,
  step: (db: Db, userId: string) => Promise<T>,
): Promise<T | null> {
  const ceremony = await take(cookieOf(request, CEREMONY_COOKIE));
  const passkey = ceremony && isExpected(ceremony.purpose) ? await passkeyById(response.id) : null;
  if (!ceremony || !passkey) {
    return null;
  }
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: ceremony.challenge,
    ...relyingParty(request),
    requireUserVerification: true,
    credential: {
      id: passkey.id,
      publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
      counter: passkey.counter,
      transports: passkey.transports,
    },
  }).catch(() => null);
  if (!result?.verified) {
    return null;
  }
  const counter = result.authenticationInfo.newCounter;
  return inTransaction(async (db) => {
    // No row if the passkey was removed in the meantime, such as a lost device's. Until the end, nobody can remove it.
    const [used] = await db
      .update(passkeys)
      .set({ counter })
      .where(eq(passkeys.id, passkey.id))
      .returning({ userId: passkeys.userId });
    return used ? step(db, used.userId) : null;
  });
}

/** The new session's token, or null. */
export const finishSignIn = (request: Request, response: AuthenticationResponseJSON): Promise<string | null> =>
  withVerified(request, response, ({ kind }) => kind === "login", createSession);

/** Whether this person has just confirmed this step. Counts once. */
export async function isConfirmed(
  request: Request,
  response: AuthenticationResponseJSON,
  userId: string,
  step: ConfirmedStep,
): Promise<boolean> {
  const confirmedBy = await withVerified(
    request,
    response,
    (purpose) => purpose.kind === "confirm" && purpose.userId === userId && purpose.step === step,
    (_db, id) => Promise.resolve(id),
  );
  return confirmedBy === userId;
}

/** The same, for a route whose request has nothing but the passkey's answer. */
export async function hasConfirmed(request: Request, userId: string, step: ConfirmedStep): Promise<boolean> {
  const answer = (await request.json().catch(() => null)) as AuthenticationResponseJSON | null;
  return answer !== null && (await isConfirmed(request, answer, userId, step));
}
