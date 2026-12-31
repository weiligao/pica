"use client";

import { useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Notice } from "./Notice";
import { createPasskey } from "./passkeyFlow";
import { ShownOnce } from "./ShownOnce";
import { heading, hint, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** The signed-in person's passkeys and recovery code, and signing out. `date` is ready to show. */
export function ProfilePanel({
  passkeys,
  messages: m,
}: {
  passkeys: { id: string; date: string }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  const add = () =>
    act(async () => {
      const result = await createPasskey({ kind: "add" });
      if (result.ok) {
        return { text: m.profile.added };
      }
      return { text: result.failure === "refused" ? m.auth.failed : m.auth[result.failure], isError: true };
    });
  const remove = (id: string) =>
    act(async () => {
      await send("DELETE", `/api/profile/passkeys/${encodeURIComponent(id)}`);
      return { text: m.profile.removed };
    });
  const renewCode = () =>
    act(async () => {
      setRecoveryCode((await send<{ recoveryCode: string }>("POST", "/api/profile/recovery-code")).recoveryCode);
      return { text: null };
    });
  const signOutOthers = () =>
    act(async () => {
      await send("DELETE", "/api/profile/sessions");
      return { text: m.profile.signedOutOthers };
    });
  const signOut = () =>
    act(async () => {
      await send("POST", "/api/auth/logout");
      window.location.assign(localePath(m.locale, "/login"));
      return { text: null };
    });

  return (
    <div className="space-y-8">
      <Notice {...outcome} />
      <section className="space-y-3">
        <h2 className={heading}>{m.profile.passkeysTitle}</h2>
        <p className={hint}>{m.profile.passkeysHint}</p>
        <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
          {passkeys.map(({ id, date }) => (
            <li key={id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-1.5 text-sm text-rock-800">
              {fill(m.profile.passkey, { date })}
              {passkeys.length > 1 && (
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={isBusy}
                  aria-label={fill(m.profile.removePasskey, { date })}
                  onClick={() => remove(id)}
                >
                  {m.profile.remove}
                </button>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className={secondaryButton} disabled={isBusy} onClick={add}>
          {m.profile.add}
        </button>
      </section>
      <section className="space-y-3">
        <h2 className={heading}>{m.profile.recoveryTitle}</h2>
        {recoveryCode ? (
          <ShownOnce key={recoveryCode} {...m.recoveryCode} secret={recoveryCode} messages={m.copy} />
        ) : (
          <>
            <p className={hint}>{m.profile.recoveryHint}</p>
            <button type="button" className={secondaryButton} disabled={isBusy} onClick={renewCode}>
              {m.profile.newRecoveryCode}
            </button>
          </>
        )}
      </section>
      <section className="space-y-3">
        <h2 className={heading}>{m.profile.signOutTitle}</h2>
        <p className={hint}>{m.profile.signOutHint}</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={secondaryButton} disabled={isBusy} onClick={signOut}>
            {m.profile.signOut}
          </button>
          <button type="button" className={secondaryButton} disabled={isBusy} onClick={signOutOthers}>
            {m.profile.signOutOthers}
          </button>
        </div>
      </section>
    </div>
  );
}
