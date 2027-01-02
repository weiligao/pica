"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { accountLine, accountName, shortNames } from "@/lib/account-text";
import { likelyHolder } from "@/lib/family";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { Owner } from "@/lib/properties";
import { Confirm } from "./Confirm";
import { Amount } from "./Amount";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { choiceOf, NOBODY_YET, ownerOf, PersonSelect, type KnownPeople } from "./PersonSelect";
import { SmallFigure } from "./PropertyFigures";
import { RemoveButton } from "./RemoveButton";
import { Select } from "./Select";
import { fieldLabel, heading, hint, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

type Account = Parameters<typeof accountLine>[0] & { id: string };
type Mortgage = Account & {
  balance: string;
  balanceDay: string;
  /** What belongs to this property. Null while its value is unknown. */
  part: string | null;
  /** As its latest document has them, with who that is, if somebody has said so. */
  borrowers: { name: string; numerator: number | null; person: Owner | null }[];
};

/** Who the names printed for a mortgage are. Its name on the page tells it from others. */
function Borrowers({
  mortgage: { id, borrowers },
  people,
  messages: m,
}: {
  mortgage: Mortgage;
  people: KnownPeople;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const names = [...new Map(borrowers.map((borrower) => [borrower.name, borrower.person]))];
  const [chosen, setChosen] = useState(
    names.map(([name, person]) => {
      const likely = person?.id ?? likelyHolder(name, people.members);
      return { name, choice: likely ? choiceOf({ id: likely, ...people }) : NOBODY_YET };
    }),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("POST", `/api/accounts/${id}/borrowers`, {
        people: chosen.map(({ name, choice }) => ({ name, owner: ownerOf(choice) })),
      });
      return { text: m.properties.saved };
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      {chosen.map(({ name, choice }) => (
        <PersonSelect
          key={name}
          label={fill(m.properties.borrower, { name })}
          value={choice}
          people={people}
          messages={m}
          onChange={(wanted) =>
            setChosen((current) => current.map((each) => (each.name === name ? { name, choice: wanted } : each)))
          }
        />
      ))}
      <button type="submit" className={secondaryButton} disabled={isBusy}>
        {m.properties.save}
      </button>
      <Notice {...outcome} />
    </form>
  );
}

/** The mortgages of a property, and those that could be assigned to it. */
export function PropertyMortgages({
  propertyId,
  mortgages,
  assignable,
  people,
  messages: m,
}: {
  propertyId: string;
  mortgages: Mortgage[];
  assignable: Account[];
  people: KnownPeople;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [wanted, setWanted] = useState("");
  const texts = m.properties;
  const names = shortNames(assignable, m);
  const mortgageNames = shortNames(mortgages, m);

  const assign = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("POST", `/api/properties/${propertyId}/mortgages`, { account: wanted });
      setWanted("");
      return { text: texts.assigned };
    });
  };
  const unassign = (id: string) => {
    act(async () => {
      await send("DELETE", `/api/properties/${propertyId}/mortgages`, { account: id });
      return { text: texts.unassigned };
    });
  };

  return (
    <section className="space-y-3">
      <h3 className={heading}>
        <Explained title={texts.mortgages} closeLabel={m.common.close}>
          <p>{texts.mortgagesHint}</p>
        </Explained>
      </h3>
      {mortgages.length === 0 ? (
        <p className={hint}>{texts.noMortgages}</p>
      ) : (
        <ul className={list}>
          {mortgages.map((mortgage, i) => (
            <li key={mortgage.id} className="flex items-center justify-between gap-3 pr-4">
              <Link
                href={localePath(m.locale, `/accounts/${mortgage.id}`)}
                className="flex min-h-14 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 px-4 py-3 hover:bg-rock-100"
              >
                <span className="min-w-0">
                  <span className="block font-medium break-words text-rock-900">{accountName(mortgage, m)}</span>{" "}
                  <span className="block text-sm break-words text-rock-600">{accountLine(mortgage, m)}</span>
                </span>{" "}
                <span className="ml-auto shrink-0 text-right">
                  <span className="block font-medium text-rock-900">
                    <Amount amount={mortgage.balance} currency={mortgage.currency} messages={m} />
                  </span>{" "}
                  <span className="block text-sm text-rock-600">{formatDay(mortgage.balanceDay, m)}</span>
                  {mortgage.part !== null && mortgage.part !== mortgage.balance && (
                    <SmallFigure term={texts.partHere}>
                      <Amount amount={mortgage.part} currency={mortgage.currency} messages={m} />
                    </SmallFigure>
                  )}
                </span>
              </Link>
              <Confirm
                question={{
                  ...texts.confirmUnassign,
                  title: fill(texts.confirmUnassign.title, { name: mortgageNames[i] ?? "" }),
                }}
                cancelLabel={m.common.cancel}
                onConfirm={() => unassign(mortgage.id)}
                trigger={(ask) => (
                  <RemoveButton
                    label={fill(texts.unassign, { name: mortgageNames[i] ?? "" })}
                    disabled={isBusy}
                    onClick={ask}
                  />
                )}
              />
            </li>
          ))}
        </ul>
      )}
      {mortgages.map((mortgage, i) => {
        const name = mortgageNames[i] ?? "";
        // Without shares in the document, it doesn't matter who they are.
        if (!mortgage.borrowers.some(({ numerator }) => numerator !== null)) {
          return null;
        }
        const fields = <Borrowers key={mortgage.id} mortgage={mortgage} people={people} messages={m} />;
        return mortgage.borrowers.some(({ person }) => person === null) ? (
          <div key={mortgage.id} className="space-y-4 rounded-md border border-glacier-300 bg-surface p-4">
            <p className="text-sm break-words text-rock-800">{fill(texts.borrowersOpen, { name })}</p>
            {fields}
          </div>
        ) : (
          <Disclosure key={mortgage.id} title={fill(texts.borrowersChange, { name })}>
            {fields}
          </Disclosure>
        );
      })}
      {assignable.length > 0 && (
        <form onSubmit={assign} className="space-y-3">
          <label className={fieldLabel}>
            <span className="block">{texts.assign}</span>
            <Select value={wanted} onChange={(event) => setWanted(event.target.value)} required>
              <option value="" disabled>
                {m.choiceForm.choose}
              </option>
              {assignable.map(({ id }, i) => (
                <option key={id} value={id}>
                  {names[i]}
                </option>
              ))}
            </Select>
          </label>
          <button type="submit" className={secondaryButton} disabled={isBusy}>
            {texts.save}
          </button>
        </form>
      )}
      <Notice {...outcome} />
    </section>
  );
}
