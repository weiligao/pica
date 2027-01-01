import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";

type ConfirmedStep = "add_passkey" | "remove_passkey" | "recovery_code" | "invite";

/** What a new passkey is for; see /api/auth/register/options. */
export type Registration =
  | { kind: "setup"; code: string; name: string }
  | { kind: "join"; token: string; name: string }
  | { kind: "recover"; code: string };

/** How it ended, for the message the page shows. */
export type Failure = "canceled" | "exists" | "tooMany" | "refused" | "nameTaken" | "failed";
type Result<T> = ({ ok: true } & T) | { ok: false; failure: Failure };
interface Saved {
  recoveryCode?: string;
}

class FlowError extends Error {
  constructor(readonly failure: Failure) {
    super(failure);
  }
}

async function post<T>(path: string, body: unknown, method: "POST" | "DELETE" = "POST"): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new FlowError(({ 403: "refused", 409: "nameTaken", 429: "tooMany" } as const)[response.status] ?? "failed");
  }
  return (await response.json()) as T;
}

async function run<T extends object>(flow: () => Promise<T>): Promise<Result<T>> {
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
    return post<object>("/api/auth/login/verify", await startAuthentication({ optionsJSON }));
  });

export const createPasskey = (registration: Registration) =>
  run(async () => {
    const optionsJSON = await post<PublicKeyCredentialCreationOptionsJSON>("/api/auth/register/options", registration);
    return post<Saved>("/api/auth/register/verify", await startRegistration({ optionsJSON }));
  });

/** Asks for one of the person's passkeys again; the answer goes to the step's own route. */
const confirm = async (step: ConfirmedStep) =>
  startAuthentication({
    optionsJSON: await post<PublicKeyCredentialRequestOptionsJSON>("/api/profile/confirm", { step }),
  });

export const renewRecoveryCode = () =>
  run(async () => post<{ recoveryCode: string }>("/api/profile/recovery-code", await confirm("recovery_code")));

export const removePasskey = (id: string) =>
  run(async () =>
    post<object>(`/api/profile/passkeys/${encodeURIComponent(id)}`, await confirm("remove_passkey"), "DELETE"),
  );

export const createInvitation = () =>
  run(async () => post<{ token: string }>("/api/invitations", await confirm("invite")));

export type PreparedPasskey = PublicKeyCredentialCreationOptionsJSON;

/** The first half of adding a passkey. The second needs a click of its own: browsers may refuse two dialogs for one. */
export const prepareAnotherPasskey = () =>
  run(async () => ({
    prepared: await post<PreparedPasskey>("/api/auth/register/options", {
      kind: "add",
      confirmation: await confirm("add_passkey"),
    }),
  }));

export const addPreparedPasskey = (optionsJSON: PreparedPasskey) =>
  run(async () => post<object>("/api/auth/register/verify", await startRegistration({ optionsJSON })));
