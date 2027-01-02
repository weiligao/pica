"use client";

import { useState, type FormEvent } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { MAX_LABEL_LENGTH, MAX_PASSWORD_LENGTH, MAX_PASSWORDS } from "@/lib/pdf-passwords";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { field, fieldLabel, hint, list, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** What passwords are saved for, and a form for a new one. A saved password is never shown again. */
export function PdfPasswords({
  passwords,
  canSave,
  messages: m,
}: {
  passwords: { id: string; label: string; isUsable: boolean }[];
  canSave: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const empty = { label: "", password: "" };
  const [typed, setTyped] = useState(empty);
  const [isShown, setIsShown] = useState(false);
  const texts = m.pdfPasswords;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("POST", "/api/pdf-passwords", typed);
      setTyped(empty);
      setIsShown(false);
      return { text: texts.saved };
    });
  };
  return (
    <>
      <p className={hint}>{texts.neverShown}</p>
      {passwords.length === 0 && canSave && <p className={hint}>{texts.empty}</p>}
      {passwords.length > 0 && (
        <ul className={list}>
          {passwords.map(({ id, label, isUsable }) => (
            <li key={id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-900">
              <span className="min-w-0 py-1 break-words">
                <span className="block font-medium">{label}</span>
                {!isUsable && <span className="block text-alert">{texts.unusable}</span>}
              </span>
              <RemoveButton
                label={fill(texts.remove, { label })}
                disabled={isBusy}
                onClick={() =>
                  act(async () => {
                    await send("DELETE", `/api/pdf-passwords/${id}`);
                    return { text: texts.removed };
                  })
                }
              />
            </li>
          ))}
        </ul>
      )}
      {!canSave && <p className="text-sm text-alert">{texts.noKey}</p>}
      {canSave && passwords.length >= MAX_PASSWORDS && <p className={hint}>{texts.full}</p>}
      {canSave && passwords.length < MAX_PASSWORDS && (
        <form onSubmit={submit} className="space-y-4 rounded-md border border-rock-200 bg-surface p-4">
          <label className={fieldLabel}>
            <span className="block">{texts.label}</span>
            <input
              className={field}
              autoComplete="off"
              maxLength={MAX_LABEL_LENGTH}
              placeholder={texts.labelExample}
              required
              value={typed.label}
              onChange={(event) => setTyped({ ...typed, label: event.target.value })}
            />
          </label>
          <label className={fieldLabel}>
            <span className="block">{texts.password}</span>
            <input
              className={field}
              type={isShown ? "text" : "password"}
              // Not one to sign in with: browsers then don't fill in another.
              autoComplete="new-password"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={MAX_PASSWORD_LENGTH}
              required
              value={typed.password}
              onChange={(event) => setTyped({ ...typed, password: event.target.value })}
            />
          </label>
          <label className="flex min-h-6 items-center gap-2 text-sm text-rock-900">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={isShown}
              onChange={(event) => setIsShown(event.target.checked)}
            />
            {texts.show}
          </label>
          <button type="submit" className={primaryButton} disabled={isBusy}>
            {texts.save}
          </button>
        </form>
      )}
      <Notice {...outcome} />
    </>
  );
}
