"use client";

import { useState, type FormEvent } from "react";
import { MAX_NAME_LENGTH } from "@/lib/accounts";
import { CONTACT_ROLES, type Contact, type ContactDetails } from "@/lib/contacts";
import { fill, type Messages } from "@/lib/i18n";
import { Confirm } from "./Confirm";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { ReachFields, ReachLinks } from "./PersonFields";
import { Select } from "./Select";
import { dangerButton, field, fieldLabel, heading, hint, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

const NOBODY: ContactDetails = { role: "manager", name: "", phone: null, email: null };

/** Adds a contact to a property, or changes or deletes `contact`. */
function ContactForm({
  propertyId,
  contact,
  messages: m,
}: {
  propertyId: string;
  contact?: Contact;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [details, setDetails] = useState<ContactDetails>(
    contact ? { role: contact.role, name: contact.name, phone: contact.phone, email: contact.email } : NOBODY,
  );
  const change = (part: Partial<ContactDetails>) => setDetails((current) => ({ ...current, ...part }));
  const texts = m.contacts;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const wanted = { ...details, phone: details.phone?.trim() ?? null, email: details.email?.trim() ?? null };
      try {
        await (contact
          ? send("PATCH", `/api/contacts/${contact.id}`, wanted)
          : send("POST", `/api/properties/${propertyId}/contacts`, wanted));
      } catch (error) {
        if (error instanceof Error && error.message === "400") {
          return { text: m.tenancies.wrongContact, isError: true };
        }
        throw error;
      }
      if (!contact) {
        setDetails(NOBODY);
      }
      return { text: m.properties.saved };
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className={fieldLabel}>
        <span className="block">{texts.role}</span>
        <Select
          value={details.role}
          onChange={(event) => change({ role: CONTACT_ROLES.find((role) => role === event.target.value) })}
        >
          {CONTACT_ROLES.map((role) => (
            <option key={role} value={role}>
              {texts.roles[role]}
            </option>
          ))}
        </Select>
      </label>
      <label className={fieldLabel}>
        <span className="block">{texts.name}</span>
        <input
          className={field}
          value={details.name}
          onChange={(event) => change({ name: event.target.value })}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          required
        />
      </label>
      <ReachFields value={details} onChange={change} messages={m} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={secondaryButton} disabled={isBusy}>
          {m.properties.save}
        </button>
        {contact && (
          <Confirm
            question={{ ...texts.confirmRemove, title: fill(texts.confirmRemove.title, { name: contact.name }) }}
            cancelLabel={m.common.cancel}
            onConfirm={() =>
              act(async () => {
                await send("DELETE", `/api/contacts/${contact.id}`);
                return { text: m.properties.removed };
              })
            }
            trigger={(ask) => (
              <button type="button" className={dangerButton} disabled={isBusy} onClick={ask}>
                {texts.remove}
              </button>
            )}
          />
        )}
      </div>
      <Notice {...outcome} />
    </form>
  );
}

/** Whom to reach about a property. */
export function PropertyContacts({
  propertyId,
  contacts,
  messages: m,
}: {
  propertyId: string;
  contacts: Contact[];
  messages: Messages;
}) {
  const texts = m.contacts;
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.title} closeLabel={m.common.close}>
          <p>{texts.hint}</p>
        </Explained>
      </h2>
      {contacts.length === 0 && <p className={hint}>{texts.empty}</p>}
      {contacts.map((contact) => (
        <article
          key={contact.id}
          className="space-y-3 rounded-md border border-rock-200 bg-surface p-4 text-sm text-rock-800"
        >
          <div>
            <h3 className="text-base font-medium break-words text-rock-900">{contact.name}</h3>
            <p className="text-rock-600">{texts.roles[contact.role]}</p>
            <ReachLinks phone={contact.phone} email={contact.email} />
          </div>
          <Disclosure title={fill(texts.editOf, { name: contact.name })}>
            <ContactForm propertyId={propertyId} contact={contact} messages={m} />
          </Disclosure>
        </article>
      ))}
      <Disclosure title={texts.add}>
        <ContactForm propertyId={propertyId} messages={m} />
      </Disclosure>
    </section>
  );
}
