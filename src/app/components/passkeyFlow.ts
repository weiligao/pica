import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";

/** What a new passkey is for; see /api/auth/register/options. */
export type Registration =
  | { kind: "setup"; code: string; name: string }
  | { kind: "join"; token: string; name: string }
  | { kind: "recover"; code: string }
  | { kind: "add" };

/** How it ended, for the message the page shows. */
export type Failure = "canceled" | "exists" | "tooMany" | "refused" | "failed";
type Result = { ok: true; recoveryCode?: string } | { ok: false; failure: Failure };

class FlowError extends Error {
  constructor(readonly failure: Failure) {
    super(failure);
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new FlowError(({ 403: "refused", 429: "tooMany" } as const)[response.status] ?? "failed");
  }
  return (await response.json()) as T;
}

async function run(flow: () => Promise<{ recoveryCode?: string }>): Promise<Result> {
  try {
    return { ok: true, ...(await flow()) };
  } catch (error) {
    if (error instanceof FlowError) {
      return { ok: false, failure: error.failure };
    }
    // The person closed the dialog or it timed out; or this device already has a passkey for them.
    const failures = new Map<string, Failure>([
      ["NotAllowedError", "canceled"],
      ["InvalidStateError", "exists"],
    ]);
    return { ok: false, failure: (error instanceof Error ? failures.get(error.name) : undefined) ?? "failed" };
  }
}

export const signIn = () =>
  run(async () => {
    const optionsJSON = await post<PublicKeyCredentialRequestOptionsJSON>("/api/auth/login/options", {});
    return post("/api/auth/login/verify", await startAuthentication({ optionsJSON }));
  });

export const createPasskey = (registration: Registration) =>
  run(async () => {
    const optionsJSON = await post<PublicKeyCredentialCreationOptionsJSON>("/api/auth/register/options", registration);
    return post("/api/auth/register/verify", await startRegistration({ optionsJSON }));
  });
