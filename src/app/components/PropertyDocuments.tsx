"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { documentKindName } from "@/lib/document-text";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { Select } from "./Select";
import { fieldLabel, heading, hint, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

type Document = Parameters<typeof documentKindName>[0] & { id: string; name: string };

/** The filed documents about a property, and those that could be. */
export function PropertyDocuments({
  propertyId,
  assigned,
  assignable,
  messages: m,
}: {
  propertyId: string;
  assigned: Document[];
  assignable: Document[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [wanted, setWanted] = useState("");
  const texts = m.propertyDocuments;
  const path = `/api/properties/${propertyId}/documents`;

  const assign = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("POST", path, { document: wanted });
      setWanted("");
      return { text: m.properties.assigned };
    });
  };
  const unassign = (id: string) => {
    act(async () => {
      await send("DELETE", path, { document: id });
      return { text: texts.unassigned };
    });
  };

  return (
    <section className="space-y-3">
      <h3 className={heading}>
        <Explained title={texts.title} closeLabel={m.common.close}>
          <p>{texts.hint}</p>
        </Explained>
      </h3>
      {assigned.length === 0 ? (
        <p className={hint}>{assignable.length === 0 ? texts.none : texts.empty}</p>
      ) : (
        <ul className={list}>
          {assigned.map((document) => (
            <li key={document.id} className="flex items-center justify-between gap-3 pr-4">
              <Link
                href={localePath(m.locale, `/documents/${document.id}`)}
                className="min-h-14 min-w-0 flex-1 px-4 py-3 hover:bg-rock-100"
              >
                <span className="block font-medium break-words text-rock-900">{document.name}</span>{" "}
                <span className="block text-sm text-rock-600">{documentKindName(document, m)}</span>
              </Link>
              <RemoveButton
                label={fill(texts.unassign, { name: document.name })}
                disabled={isBusy}
                onClick={() => unassign(document.id)}
              />
            </li>
          ))}
        </ul>
      )}
      {assignable.length > 0 && (
        <form onSubmit={assign} className="space-y-3">
          <label className={fieldLabel}>
            <span className="block">{texts.assign}</span>
            <Select value={wanted} onChange={(event) => setWanted(event.target.value)} required>
              <option value="" disabled>
                {m.choiceForm.choose}
              </option>
              {assignable.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
          <button type="submit" className={secondaryButton} disabled={isBusy}>
            {m.properties.save}
          </button>
        </form>
      )}
      <Notice {...outcome} />
    </section>
  );
}
