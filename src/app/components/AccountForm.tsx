"use client";

import { useState, type FormEvent } from "react";
import { ACCOUNT_TYPES, MAX_NAME_LENGTH, type AccountDetails, type AccountType } from "@/lib/accounts";
import { fill, type Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { field, heading, hint, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

const label = "block text-sm font-medium text-rock-900";
/** What people can change about an account. Sends only what differs, so as not to undo what somebody else just changed. */
export function AccountForm({
  id,
  details,
  members,
  printedName,
  messages: m,
}: {
  id: string;
  details: AccountDetails;
  members: { id: string; name: string }[];
  /** As the bank printed it on the latest statement. */
  printedName: string | null;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  // What this person last saw or saved. Not `details`, which also brings what others change meanwhile.
  const [shown, setShown] = useState(details);
  const [wanted, setWanted] = useState(details);
  const set = (part: Partial<AccountDetails>) => setWanted((current) => ({ ...current, ...part }));
  const texts = m.accounts;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const typed = wanted.name?.trim() ?? "";
      const name = typed === "" ? null : typed;
      await send("PATCH", `/api/accounts/${id}`, {
        ...(name !== shown.name && { name }),
        ...(wanted.type !== shown.type && { type: wanted.type }),
        ...(wanted.holder !== shown.holder && { holder: wanted.holder }),
      });
      setShown({ ...wanted, name });
      return { text: texts.saved };
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <h2 className={heading}>{texts.editTitle}</h2>
      <div className="space-y-1">
        <label htmlFor="name" className={label}>
          {texts.name}
        </label>
        <input
          id="name"
          className={field}
          value={wanted.name ?? ""}
          onChange={(event) => set({ name: event.target.value })}
          placeholder={m.accountTypes[wanted.type]}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          aria-describedby="name-hint"
        />
        <p id="name-hint" className={hint}>
          {texts.nameHint}
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor="type" className={label}>
          {texts.type}
        </label>
        <select
          id="type"
          className={field}
          value={wanted.type}
          onChange={(event) => set({ type: event.target.value as AccountType })}
          aria-describedby="type-hint"
        >
          {ACCOUNT_TYPES.map((type) => (
            <option key={type} value={type}>
              {m.accountTypes[type]}
            </option>
          ))}
        </select>
        <p id="type-hint" className={hint}>
          {m.accountTypeHints[wanted.type]}
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor="holder" className={label}>
          {texts.holder}
        </label>
        <select
          id="holder"
          className={field}
          value={wanted.holder ?? ""}
          onChange={(event) => set({ holder: event.target.value || null })}
          aria-describedby="holder-hint"
        >
          <option value="">{texts.holderOpen}</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </select>
        <p id="holder-hint" className={hint}>
          {texts.holderHint}
          {printedName && ` ${fill(texts.printedName, { name: printedName })}`}
        </p>
      </div>
      <Notice {...outcome} />
      <button type="submit" className={primaryButton} disabled={isBusy}>
        {texts.save}
      </button>
    </form>
  );
}
