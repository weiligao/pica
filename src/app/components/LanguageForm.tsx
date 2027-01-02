"use client";

import { useState, type FormEvent } from "react";
import type { Messages } from "@/lib/i18n";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/lib/i18n/locale";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { heading, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Which language the pages have in this browser. */
export function LanguageForm({ messages: m }: { messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [wanted, setWanted] = useState(m.locale);
  const texts = m.profile;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("POST", "/api/profile/language", { language: wanted });
      // Anew, as the browser keeps the pages it has in the old language.
      window.location.reload();
      return { text: null };
    });
  };
  return (
    <form onSubmit={submit} className="mb-8 space-y-3">
      <h2 className={heading}>
        <Explained title={texts.languageTitle} titleId="language-title" closeLabel={m.common.close}>
          <p>{texts.languageHint}</p>
        </Explained>
      </h2>
      <div className="flex flex-wrap gap-3">
        <Select
          id="language"
          value={wanted}
          onChange={(event) => setWanted(event.target.value as Locale)}
          aria-labelledby="language-title"
        >
          {LOCALES.map((locale) => (
            <option key={locale} value={locale} lang={locale}>
              {LOCALE_NAMES[locale]}
            </option>
          ))}
        </Select>
        <button type="submit" className={secondaryButton} disabled={isBusy}>
          {texts.saveLanguage}
        </button>
      </div>
      <Notice {...outcome} />
    </form>
  );
}
