"use client";

import { useState, type FormEvent } from "react";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { createPasskey, type Failure, type Registration } from "./passkeyFlow";
import { ShownOnce } from "./ShownOnce";
import { field, hint, primaryButton } from "./styles";

type Kind = "setup" | "join" | "recover";

function Field({ name, label, help, ...input }: { name: string; label: string; help: string } & InputProps) {
  return (
    <div className="space-y-1">
      <label htmlFor={name} className="block text-sm font-medium text-rock-900">
        {label}
      </label>
      <input id={name} name={name} required className={field} aria-describedby={`${name}-hint`} {...input} />
      <p id={`${name}-hint`} className={hint}>
        {help}
      </p>
    </div>
  );
}
type InputProps = Pick<React.ComponentProps<"input">, "autoComplete" | "maxLength" | "autoCapitalize" | "spellCheck">;

/** Creates a person's first or new passkey, then shows their recovery code. */
export function SignUpForm({ kind, messages: m }: { kind: Kind; messages: Messages }) {
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  if (recoveryCode) {
    return (
      <div className="space-y-4">
        <ShownOnce {...m.recoveryCode} secret={recoveryCode} messages={m.copy} />
        {/* Loads the page anew: the browser is signed in now. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={primaryButton}>
          {m.recoveryCode.done}
        </a>
      </div>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "");
    // The invitation is after the "#", which browsers never send, so it is in no log.
    const token = window.location.hash.slice(1) || "-";
    const registrations: Record<Kind, Registration> = {
      setup: { kind: "setup", code: value("code"), name: value("name") },
      join: { kind: "join", token, name: value("name") },
      recover: { kind: "recover", code: value("code") },
    };
    setIsBusy(true);
    setFailure(null);
    const result = await createPasskey(registrations[kind]);
    setIsBusy(false);
    if (result.ok) {
      setRecoveryCode(result.recoveryCode ?? null);
    } else {
      setFailure(result.failure);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      {kind !== "join" && (
        <Field
          name="code"
          label={m[kind].code}
          help={m[kind].codeHint}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={200}
        />
      )}
      {kind !== "recover" && (
        <Field name="name" label={m.auth.name} help={m.auth.nameHint} autoComplete="given-name" maxLength={40} />
      )}
      <p className={hint}>{m.auth.passkeyHint}</p>
      <Notice isError text={failure && (failure === "refused" ? m[kind].refused : m.auth[failure])} />
      <button type="submit" disabled={isBusy} className={primaryButton}>
        {m.auth.createPasskey}
      </button>
    </form>
  );
}
