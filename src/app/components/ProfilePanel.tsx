"use client";

import { useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import {
  addPreparedPasskey,
  prepareAnotherPasskey,
  removePasskey,
  renewRecoveryCode,
  type Failure,
  type PreparedPasskey,
} from "./passkeyFlow";
import { ShownOnce } from "./ShownOnce";
import { announceSignOut } from "./SignedOutElsewhere";
import { heading, hint, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

type Section = "passkeys" | "recovery" | "signOut";

/** The signed-in person's passkeys and recovery code, and signing out. `date` is ready to show. */
export function ProfilePanel({
  passkeys,
  messages: m,
}: {
  passkeys: { id: string; date: string }[];
  messages: Messages;
}) {
  const { act: run, isBusy, outcome } = useAction(m.auth.failed);
  const [section, setSection] = useState<Section>("passkeys");
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  // Confirmed with an existing passkey, so the new one can be created.
  const [prepared, setPrepared] = useState<PreparedPasskey | null>(null);

  // What came of a click shows up next to its button: at the top of the page it can be out of sight.
  const act = (from: Section, action: Parameters<typeof run>[0]) => {
    setSection(from);
    run(action);
  };
  const noticeOf = (own: Section) => <Notice {...(section === own ? outcome : { text: null })} />;

  const failed = (failure: Failure) => ({
    text: failure === "refused" ? m.auth.failed : m.auth[failure],
    isError: true,
  });

  const confirmToAdd = () =>
    act("passkeys", async () => {
      const result = await prepareAnotherPasskey();
      if (!result.ok) {
        return failed(result.failure);
      }
      setPrepared(result.prepared);
      return { text: m.profile.confirmed };
    });
  const add = (options: PreparedPasskey) =>
    act("passkeys", async () => {
      const result = await addPreparedPasskey(options);
      // After closing the dialog, the same click works again.
      if (result.ok || result.failure !== "canceled") {
        setPrepared(null);
      }
      return result.ok ? { text: m.profile.added } : failed(result.failure);
    });
  const remove = (id: string) =>
    act("passkeys", async () => {
      const result = await removePasskey(id);
      return result.ok ? { text: m.profile.removed } : failed(result.failure);
    });
  const renewCode = () =>
    act("recovery", async () => {
      const result = await renewRecoveryCode();
      if (!result.ok) {
        return failed(result.failure);
      }
      setRecoveryCode(result.recoveryCode);
      return { text: null };
    });
  const signOutOthers = () =>
    act("signOut", async () => {
      await send("DELETE", "/api/profile/sessions");
      return { text: m.profile.signedOutOthers };
    });
  const signOut = () =>
    act("signOut", async () => {
      await send("POST", "/api/auth/logout");
      announceSignOut();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Loads the page anew, so that nothing stays of what was shown.
      window.location.assign("/login");
      return { text: null };
    });

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className={heading}>
          <Explained title={m.profile.passkeysTitle} closeLabel={m.common.close}>
            <p>{m.profile.passkeysHint}</p>
            <p>{m.profile.addHint}</p>
          </Explained>
        </h2>
        <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
          {passkeys.map(({ id, date }) => (
            <li key={id} className="flex min-h-15 items-center justify-between gap-3 px-4 py-2 text-sm text-rock-800">
              {fill(m.profile.passkey, { date })}
              {passkeys.length > 1 && (
                <RemoveButton
                  label={fill(m.profile.removePasskey, { date })}
                  disabled={isBusy}
                  onClick={() => remove(id)}
                />
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={secondaryButton}
          disabled={isBusy}
          onClick={() => (prepared ? add(prepared) : confirmToAdd())}
        >
          {prepared ? m.profile.create : m.profile.add}
        </button>
        {noticeOf("passkeys")}
      </section>
      <section className="space-y-3">
        <h2 className={heading}>
          <Explained title={m.profile.recoveryTitle} closeLabel={m.common.close}>
            <p>{m.profile.recoveryHint}</p>
          </Explained>
        </h2>
        {recoveryCode ? (
          <ShownOnce key={recoveryCode} {...m.recoveryCode} secret={recoveryCode} messages={m.copy} />
        ) : (
          <>
            <p className={hint}>{m.profile.recoveryWarning}</p>
            <button type="button" className={secondaryButton} disabled={isBusy} onClick={renewCode}>
              {m.profile.newRecoveryCode}
            </button>
          </>
        )}
        {noticeOf("recovery")}
      </section>
      <section className="space-y-3">
        <h2 className={heading}>
          <Explained title={m.profile.signOutTitle} closeLabel={m.common.close}>
            <p>{m.profile.signOutHint}</p>
          </Explained>
        </h2>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={secondaryButton} disabled={isBusy} onClick={signOut}>
            {m.profile.signOut}
          </button>
          <button type="button" className={secondaryButton} disabled={isBusy} onClick={signOutOthers}>
            {m.profile.signOutOthers}
          </button>
        </div>
        {noticeOf("signOut")}
      </section>
    </div>
  );
}
