"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { PropertyDetails } from "@/lib/properties";
import { Confirm } from "./Confirm";
import { Notice } from "./Notice";
import { PropertyFields } from "./PropertyFields";
import { heading, primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Changes a property's details, or deletes it. */
export function PropertyForm({
  id,
  details,
  messages: m,
}: {
  id: string;
  details: PropertyDetails;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const router = useRouter();
  const [wanted, setWanted] = useState(details);
  const texts = m.properties;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("PATCH", `/api/properties/${id}`, wanted);
      return { text: texts.saved };
    });
  };
  const remove = () => {
    act(async () => {
      await send("DELETE", `/api/properties/${id}`);
      router.replace(localePath(m.locale, "/properties"));
      return { text: texts.removed };
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <h2 className={heading}>{texts.editTitle}</h2>
      <PropertyFields
        value={wanted}
        messages={m}
        onChange={(part) => setWanted((current) => ({ ...current, ...part }))}
      />
      <Notice {...outcome} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primaryButton} disabled={isBusy}>
          {texts.save}
        </button>
        <Confirm
          question={{ ...texts.confirmRemove, title: fill(texts.confirmRemove.title, { name: details.name }) }}
          cancelLabel={m.common.cancel}
          onConfirm={remove}
          trigger={(ask) => (
            <button type="button" className={secondaryButton} disabled={isBusy} onClick={ask}>
              {texts.remove}
            </button>
          )}
        />
      </div>
    </form>
  );
}
