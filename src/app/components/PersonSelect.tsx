"use client";

import { MAX_NAME_LENGTH } from "@/lib/accounts";
import type { Messages } from "@/lib/i18n";
import type { ChosenOwner } from "@/lib/properties";
import { Select } from "./Select";
import { field, fieldLabel } from "./styles";

/** Who can own or owe a part: who signs in, and everybody named before. */
export interface KnownPeople {
  members: { id: string; name: string }[];
  coOwners: { id: string; name: string; isFamily: boolean }[];
}

/** What is chosen in the field, such as "user:" with an ID; empty for nothing yet. The name is only for somebody new. */
export interface PersonChoice {
  key: string;
  name: string;
}
export const NOBODY_YET: PersonChoice = { key: "", name: "" };
const OPEN = "open";
const NEW_FAMILY = "family";
const NEW_OUTSIDE = "outside";

export const choiceOf = ({ id, members }: { id: string | null } & KnownPeople): PersonChoice => ({
  key: id === null ? OPEN : `${members.some((member) => member.id === id) ? "user" : "coOwner"}:${id}`,
  name: "",
});

export function ownerOf({ key, name }: PersonChoice): ChosenOwner {
  if (key === OPEN) {
    return null;
  }
  if (key === NEW_FAMILY || key === NEW_OUTSIDE) {
    return { name: name.trim(), isFamily: key === NEW_FAMILY };
  }
  const id = key.slice(key.indexOf(":") + 1);
  return key.startsWith("user:") ? { user: id } : { coOwner: id };
}

/** Chooses a person Pica knows, or somebody new by name. */
export function PersonSelect({
  label,
  value,
  canBeOpen = false,
  people: { members, coOwners },
  messages: m,
  onChange,
}: {
  label: string;
  value: PersonChoice;
  /** Whether nobody has to be chosen yet. */
  canBeOpen?: boolean;
  people: KnownPeople;
  messages: Messages;
  onChange: (value: PersonChoice) => void;
}) {
  const texts = m.properties;
  return (
    <>
      <label className={fieldLabel}>
        <span className="block break-words">{label}</span>
        <Select value={value.key} onChange={(event) => onChange({ ...value, key: event.target.value })} required>
          <option value="" disabled>
            {m.choiceForm.choose}
          </option>
          {members.map(({ id, name }) => (
            <option key={id} value={`user:${id}`}>
              {name}
            </option>
          ))}
          {coOwners.map(({ id, name, isFamily }) => (
            <option key={id} value={`coOwner:${id}`}>
              {isFamily ? name : `${name} (${texts.outside})`}
            </option>
          ))}
          <option value={NEW_FAMILY}>{texts.newFamily}</option>
          <option value={NEW_OUTSIDE}>{texts.newOutside}</option>
          {canBeOpen && <option value={OPEN}>{texts.ownerOpen}</option>}
        </Select>
      </label>
      {(value.key === NEW_FAMILY || value.key === NEW_OUTSIDE) && (
        <label className={fieldLabel}>
          <span className="block">{texts.newName}</span>
          <input
            className={field}
            value={value.name}
            onChange={(event) => onChange({ ...value, name: event.target.value })}
            pattern=".*\S.*"
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            required
          />
        </label>
      )}
    </>
  );
}
