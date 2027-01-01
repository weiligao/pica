"use client";

import { fill, type Messages } from "@/lib/i18n";
import { MAX_OWNERS, parseShare, problemWith, type ChosenOwner } from "@/lib/properties";
import type { Share } from "@/lib/loans";
import { Explained } from "./Explained";
import { choiceOf, NOBODY_YET, ownerOf, PersonSelect, type KnownPeople, type PersonChoice } from "./PersonSelect";
import { RemoveButton } from "./RemoveButton";
import { field, fieldLabel, secondaryButton } from "./styles";

export interface ShareRow {
  /** Only to tell the rows apart. */
  key: string;
  person: PersonChoice;
  /** As typed. */
  share: string;
}

const newRow = (person = NOBODY_YET, share = ""): ShareRow => ({ key: crypto.randomUUID(), person, share });

/** The fields filled in with who owns it now. */
export const rowsOf = (shares: (Share & { owner: { id: string | null } })[], people: KnownPeople): ShareRow[] =>
  shares.map(({ owner: { id }, numerator, denominator }, i) => ({
    // The same on the server and in the browser.
    key: String(i),
    person: choiceOf({ id, ...people }),
    share: `${numerator}/${denominator}`,
  }));

/** What to send, or what is wrong. */
export function sharesOf(
  rows: ShareRow[],
  { properties: texts }: Messages,
): { shares: (Share & { owner: ChosenOwner })[] } | { problem: string } {
  const shares = rows.flatMap(({ person, share }) => {
    const parsed = parseShare(share);
    return parsed ? [{ owner: ownerOf(person), ...parsed }] : [];
  });
  if (shares.length < rows.length) {
    return { problem: texts.shareWrong };
  }
  const problem = problemWith(shares);
  return problem ? { problem: texts.shareProblems[problem] } : { shares };
}

/** Who owns how much: a person and a share for each. */
export function ShareFields({
  rows,
  people,
  isBusy,
  messages: m,
  onChange,
}: {
  rows: ShareRow[];
  people: KnownPeople;
  isBusy: boolean;
  messages: Messages;
  onChange: (rows: ShareRow[]) => void;
}) {
  const texts = m.properties;
  const change = (key: string, part: Partial<ShareRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...part } : row)));
  return (
    <div className="space-y-3">
      {rows.map(({ key, person, share }, i) => {
        const number = { number: String(i + 1) };
        return (
          <fieldset key={key} className="space-y-3 rounded-md border border-rock-200 p-3">
            <legend className="px-1 text-sm font-medium text-rock-900">{fill(texts.personNumber, number)}</legend>
            <PersonSelect
              label={texts.person}
              value={person}
              canBeOpen
              people={people}
              messages={m}
              onChange={(chosen) => change(key, { person: chosen })}
            />
            <div className="flex items-end gap-3">
              <div className={`${fieldLabel} flex-1`}>
                <Explained title={texts.share} titleId={`share-${key}`} closeLabel={m.common.close}>
                  <p>{texts.shareHint}</p>
                </Explained>
                <input
                  className={field}
                  value={share}
                  onChange={(event) => change(key, { share: event.target.value })}
                  placeholder="1/2"
                  maxLength={20}
                  autoComplete="off"
                  aria-labelledby={`share-${key}`}
                  required
                />
              </div>
              {rows.length > 1 && (
                <RemoveButton
                  label={fill(texts.removePerson, number)}
                  disabled={isBusy}
                  onClick={() => onChange(rows.filter((row) => row.key !== key))}
                />
              )}
            </div>
          </fieldset>
        );
      })}
      {rows.length < MAX_OWNERS && (
        <button
          type="button"
          className={secondaryButton}
          disabled={isBusy}
          onClick={() => onChange([...rows, newRow()])}
        >
          {texts.addPerson}
        </button>
      )}
    </div>
  );
}
