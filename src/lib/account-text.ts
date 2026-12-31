import type { AccountDetails } from "./accounts";
import { fill, type Messages } from "./i18n";

/** The name somebody chose, or the type's. */
export const accountName = ({ name, type }: Pick<AccountDetails, "name" | "type">, { accountTypes }: Messages) =>
  name ?? accountTypes[type];

/** The line that tells accounts with the same name apart. The type is only needed once a chosen name replaces it. */
export const accountLine = (
  account: Pick<AccountDetails, "name" | "type"> & { bank: string; lastDigits: string; currency: string },
  { accountTypes }: Messages,
) =>
  [
    ...(account.name ? [accountTypes[account.type]] : []),
    `${account.bank} ·· ${account.lastDigits}`,
    account.currency,
  ].join(" · ");

/** "Anna, Beat und Clara". */
export const listNames = (names: string[], { intlLocale }: Pick<Messages, "intlLocale">) =>
  new Intl.ListFormat(intlLocale).format(names);

/** One sentence for each thing a change-log entry changed. `names` are those of the people the reader may see. */
export function describeChange(
  { before, after }: Record<"before" | "after", Partial<AccountDetails>>,
  names: Map<string, string>,
  messages: Messages,
): string[] {
  const { accounts: texts, accountTypes } = messages;
  const { log } = texts;
  const holders = (ids: string[] = []) => {
    const known = ids.flatMap((id) => names.get(id) ?? []).sort((a, b) => a.localeCompare(b, messages.intlLocale));
    return listNames(known.length < ids.length ? [...known, log.someone] : known, messages);
  };
  const lines: string[] = [];
  const add = (label: string, from: string, to: string) => lines.push(fill(log.changed, { label, from, to }));
  if (after.name !== undefined) {
    add(texts.name, before.name ?? log.noName, after.name ?? log.noName);
  }
  if (after.type && before.type) {
    add(texts.type, accountTypes[before.type], accountTypes[after.type]);
  }
  if (after.holders) {
    add(texts.holders, holders(before.holders), holders(after.holders));
  }
  if (after.visibility && before.visibility) {
    add(texts.visibility, texts[before.visibility], texts[after.visibility]);
  }
  return lines;
}
