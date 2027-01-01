"use client";

import { useState, type FormEvent } from "react";
import type { Messages } from "@/lib/i18n";
import { cleanPath, MAX_PATH_LENGTH } from "@/lib/import/folder-path";
import { Notice } from "./Notice";
import { field, hint, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Where Claude finds the inbox. The hints are always visible, as a wrong path stops the import. */
export function ImportFoldersForm({
  folder,
  dryRunFolder,
  messages: m,
}: {
  folder: string | null;
  dryRunFolder: string | null;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [typed, setTyped] = useState({ folder: folder ?? "", dryRunFolder: dryRunFolder ?? "" });
  const texts = m.importSetup;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const wanted = { folder: cleanPath(typed.folder), dryRunFolder: cleanPath(typed.dryRunFolder) };
      if (wanted.folder === null || (wanted.dryRunFolder === null && typed.dryRunFolder.trim() !== "")) {
        return { text: texts.invalid, isError: true };
      }
      await send("PATCH", "/api/import-folders", wanted);
      setTyped({ folder: wanted.folder, dryRunFolder: wanted.dryRunFolder ?? "" });
      return { text: texts.saved };
    });
  };

  const fields = [
    { key: "folder", label: texts.folder, example: texts.folderExample, hints: [texts.folderHint, texts.movedHint] },
    {
      key: "dryRunFolder",
      label: texts.dryRunFolder,
      example: texts.dryRunFolderExample,
      hints: [texts.dryRunFolderHint],
    },
  ] as const;
  return (
    <form onSubmit={submit} className="space-y-6">
      {fields.map(({ key, label, example, hints }) => (
        <div key={key} className="space-y-1">
          <label htmlFor={key} className="block text-sm font-medium text-rock-900">
            {label}
          </label>
          <input
            id={key}
            className={field}
            value={typed[key]}
            placeholder={example}
            onChange={(event) => setTyped((current) => ({ ...current, [key]: event.target.value }))}
            maxLength={MAX_PATH_LENGTH}
            required={key === "folder"}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby={`${key}-hint`}
          />
          <div id={`${key}-hint`} className={`${hint} space-y-1`}>
            {hints.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        </div>
      ))}
      <button type="submit" className={primaryButton} disabled={isBusy}>
        {texts.save}
      </button>
      <Notice {...outcome} />
    </form>
  );
}
