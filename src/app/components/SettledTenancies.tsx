"use client";

import Link from "next/link";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Notice } from "./Notice";
import { heading, list, secondaryButton, textLink } from "./styles";
import { send, useAction } from "./useAction";

interface Ended {
  id: string;
  name: string;
  lastDay: string;
  properties: { id: string; name: string }[];
}

/** Tenancies that are over, and whether the tenant's phone number and e-mail can be deleted. */
export function SettledTenancies({ tenancies, messages: m }: { tenancies: Ended[]; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.tenancies;
  const settle = (id: string) => {
    act(async () => {
      await send("DELETE", `/api/tenancies/${id}/contact`);
      return { text: texts.settledSaved };
    });
  };
  return (
    <>
      {tenancies.length > 0 && (
        <section className="space-y-3">
          <h2 className={heading}>{texts.checkTitle}</h2>
          <ul className={list}>
            {tenancies.map(({ id, name, lastDay, properties }) => (
              <li key={id} className="space-y-3 p-4 text-sm text-rock-800">
                <p id={`tenancy-${id}`} className="break-words">
                  {fill(texts.checkText, { name, day: formatDay(lastDay, m) })}
                </p>
                <p className="flex flex-wrap gap-x-4 gap-y-1">
                  {properties.map((property) => (
                    <Link
                      key={property.id}
                      href={localePath(m.locale, `/properties/${property.id}`)}
                      prefetch={false}
                      className={`${textLink} inline-block min-h-6 break-words`}
                    >
                      {property.name}
                    </Link>
                  ))}
                </p>
                <button
                  type="button"
                  className={secondaryButton}
                  aria-describedby={`tenancy-${id}`}
                  disabled={isBusy}
                  onClick={() => settle(id)}
                >
                  {texts.settled}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Notice {...outcome} />
    </>
  );
}
