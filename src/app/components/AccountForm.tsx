"use client";

import { useState, type FormEvent } from "react";
import { ACCOUNT_TYPES, MAX_NAME_LENGTH, type AccountDetails, type AccountType } from "@/lib/accounts";
import { fill, type Messages } from "@/lib/i18n";
import { MAX_WEBSITE_LENGTH, websiteFrom } from "@/lib/website";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { field, heading, hint, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

const label = "block text-sm font-medium text-rock-900";
/** What people can change about an account. Sends only what differs, so as not to undo what somebody else just changed. */
export function AccountForm({
  id,
  bank,
  details,
  members,
  printedName,
  messages: m,
}: {
  id: string;
  bank: string;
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
      const address = wanted.website?.trim() ?? "";
      const website = address === "" ? null : websiteFrom(address);
      if (address !== "" && website === null) {
        return { text: texts.websiteWrong, isError: true };
      }
      await send("PATCH", `/api/accounts/${id}`, {
        ...(name !== shown.name && { name }),
        ...(wanted.type !== shown.type && { type: wanted.type }),
        ...(wanted.holder !== shown.holder && { holder: wanted.holder }),
        ...(website !== shown.website && { website }),
      });
      setShown({ ...wanted, name, website });
      set({ website });
      return { text: texts.saved };
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <h2 className={heading}>{texts.editTitle}</h2>
      <div className="space-y-1">
        <div className={label}>
          <Explained title={texts.name} titleId="name-title" closeLabel={m.common.close}>
            <p>{texts.nameHint}</p>
          </Explained>
        </div>
        <input
          id="name"
          className={`${field} sm:max-w-sm`}
          value={wanted.name ?? ""}
          onChange={(event) => set({ name: event.target.value })}
          placeholder={m.accountTypes[wanted.type]}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          aria-labelledby="name-title"
        />
      </div>
      <div className="space-y-1">
        <div className={label}>
          <Explained title={texts.type} titleId="type-title" closeLabel={m.common.close}>
            <p>{m.accountTypeHints[wanted.type]}</p>
          </Explained>
        </div>
        <Select
          id="type"
          value={wanted.type}
          onChange={(event) => set({ type: event.target.value as AccountType })}
          aria-labelledby="type-title"
        >
          {ACCOUNT_TYPES.map((type) => (
            <option key={type} value={type}>
              {m.accountTypes[type]}
            </option>
          ))}
        </Select>
      </div>
      <div className="space-y-1">
        <div className={label}>
          <Explained title={texts.holder} titleId="holder-title" closeLabel={m.common.close}>
            <p>{texts.holderHint}</p>
          </Explained>
        </div>
        <Select
          id="holder"
          value={wanted.holder ?? ""}
          onChange={(event) => set({ holder: event.target.value || null })}
          aria-labelledby="holder-title"
          aria-describedby={printedName ? "holder-hint" : undefined}
        >
          <option value="">{texts.holderOpen}</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </Select>
        {printedName && (
          <p id="holder-hint" className={hint}>
            {fill(texts.printedName, { name: printedName })}
          </p>
        )}
      </div>
      <div className="space-y-1">
        <div className={label}>
          <Explained title={texts.website} titleId="website-title" closeLabel={m.common.close}>
            <p>{fill(texts.websiteHint, { bank })}</p>
          </Explained>
        </div>
        <input
          id="website"
          className={`${field} sm:max-w-sm`}
          value={wanted.website ?? ""}
          onChange={(event) => set({ website: event.target.value })}
          inputMode="url"
          maxLength={MAX_WEBSITE_LENGTH}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          aria-labelledby="website-title"
          aria-describedby="website-warning"
        />
        <p id="website-warning" className={hint}>
          {fill(texts.websiteWarning, { bank })}
        </p>
      </div>
      <Notice {...outcome} />
      <button type="submit" className={primaryButton} disabled={isBusy}>
        {texts.save}
      </button>
    </form>
  );
}
