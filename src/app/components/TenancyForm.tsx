"use client";

import { useState, type FormEvent } from "react";
import { fill, type Messages } from "@/lib/i18n";
import type { Tenancy, TenancyDetails } from "@/lib/tenancies";
import { Confirm } from "./Confirm";
import { Notice } from "./Notice";
import { NO_RENT, parseRents, RentFields, type RentedProperty, type TypedRents } from "./RentFields";
import { dangerButton, secondaryButton } from "./styles";
import { TenancyFields } from "./TenancyFields";
import { send, useAction } from "./useAction";

const trimmed = ({ name, phone, email, firstDay, lastDay }: TenancyDetails): TenancyDetails => ({
  ...{ name, firstDay, lastDay, phone: phone?.trim() ?? null, email: email?.trim() ?? null },
});
const isReversed = ({ firstDay, lastDay }: TenancyDetails) => lastDay !== null && lastDay < firstDay;
/** What `send` throws with the answer's status. */
const hasStatus = (error: unknown, status: number) => error instanceof Error && error.message === String(status);

/** Adds who rents a property, with the first rents. */
export function NewTenancy({
  property,
  others,
  currency,
  today,
  messages: m,
}: {
  property: RentedProperty;
  others: RentedProperty[];
  currency: string;
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const noDetails: TenancyDetails = { name: "", phone: null, email: null, firstDay: today, lastDay: null };
  const noRents: TypedRents = { [property.id]: NO_RENT };
  const [details, setDetails] = useState(noDetails);
  const [rents, setRents] = useState(noRents);
  const texts = m.tenancies;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const chosen = parseRents(rents);
      if (!chosen) {
        return { text: texts.wrongRent, isError: true };
      }
      if (isReversed(details)) {
        return { text: texts.wrongDays, isError: true };
      }
      try {
        await send("POST", "/api/tenancies", { ...trimmed(details), rents: chosen });
      } catch (error) {
        if (hasStatus(error, 400)) {
          return { text: texts.wrongContact, isError: true };
        }
        throw error;
      }
      setDetails(noDetails);
      setRents(noRents);
      return { text: m.properties.saved };
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <TenancyFields
        value={details}
        onChange={(part) => setDetails((current) => ({ ...current, ...part }))}
        messages={m}
      />
      <RentFields
        rented={[property]}
        others={others}
        currency={currency}
        value={rents}
        onChange={setRents}
        messages={m}
      />
      <button type="submit" className={secondaryButton} disabled={isBusy}>
        {m.properties.save}
      </button>
      <Notice {...outcome} />
    </form>
  );
}

/** Changes who rents, how to reach them, and from when to when, or deletes it all. */
export function TenancyForm({ tenancy, messages: m }: { tenancy: Tenancy; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [details, setDetails] = useState(trimmed(tenancy));
  const texts = m.tenancies;
  const path = `/api/tenancies/${tenancy.id}`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      if (isReversed(details)) {
        return { text: texts.wrongDays, isError: true };
      }
      try {
        await send("PATCH", path, trimmed(details));
      } catch (error) {
        if (hasStatus(error, 409)) {
          return { text: texts.laterRent, isError: true };
        }
        if (hasStatus(error, 400)) {
          return { text: texts.wrongContact, isError: true };
        }
        throw error;
      }
      return { text: m.properties.saved };
    });
  };
  const remove = () => {
    act(async () => {
      await send("DELETE", path);
      return { text: texts.removed };
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <TenancyFields
        value={details}
        onChange={(part) => setDetails((current) => ({ ...current, ...part }))}
        messages={m}
      />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={secondaryButton} disabled={isBusy}>
          {m.properties.save}
        </button>
        <Confirm
          question={{ ...texts.confirmRemove, title: fill(texts.confirmRemove.title, { name: tenancy.name }) }}
          cancelLabel={m.common.cancel}
          onConfirm={remove}
          trigger={(ask) => (
            <button type="button" className={dangerButton} disabled={isBusy} onClick={ask}>
              {texts.remove}
            </button>
          )}
        />
      </div>
      <Notice {...outcome} />
    </form>
  );
}
