/** The log by what it is about: each person's accounts, the properties, and the rest. */
import { accountTitle } from "./account-text";
import type { AccountType } from "./accounts";
import type { ChangeNames } from "./change-text";
import type { Change, ChangeEntry } from "./changes";
import type { Messages } from "./i18n";
import type { ImportEntry } from "./import-log";

interface Person {
  id: string;
  name: string;
}

interface Account {
  id: string;
  name: string | null;
  type: AccountType;
  lastDigits: string;
  bank: string;
  holder: Person | null;
}

export interface ChangeGroup {
  key: string;
  /** Null for the rest, which has no smaller groups. */
  title: string | null;
  /** To its page. */
  path?: string;
  /** What the group is about, as a change's own path or name. Each change needn't say it again. */
  about?: string;
  changes: ChangeEntry[];
  imports: ImportEntry[];
}

const REST = "rest";

/** The group a change belongs to. A payment belongs to its account. */
function keyOf({ table, subject }: Change, names: ChangeNames): string {
  const { id, payment_id, property_id, tenancy_id, account_id, user_id } = subject;
  if (payment_id) {
    // Also one that was assigned to a property.
    const payment = names.payments.get(payment_id);
    return payment ? `account ${payment.accountId}` : REST;
  }
  const propertyId = table === "properties" ? id : property_id;
  if (propertyId) {
    return `property ${propertyId}`;
  }
  const tenancyId = table === "tenancies" ? id : tenancy_id;
  if (tenancyId) {
    return `tenancy ${tenancyId}`;
  }
  const accountId = table === "accounts" ? id : account_id;
  if (accountId) {
    return `account ${accountId}`;
  }
  return user_id ? `person ${user_id}` : REST;
}

/** Each account's part of an import, or all of one without any, such as a file that waits. */
function partsByKey(entry: ImportEntry): [string, ImportEntry][] {
  const { parts, questions } = entry;
  if (parts.length === 0) {
    return [[REST, entry]];
  }
  return parts.map((part) => [
    `account ${part.accountId}`,
    {
      ...entry,
      parts: [part],
      questions: questions.filter(({ accountId }) => accountId === null || accountId === part.accountId),
    },
  ]);
}

/** Sections with their groups, in the order of the accounts' page. All stays newest first, and empty groups out. */
export function inGroups(
  { changes: entries, imports }: { changes: ChangeEntry[]; imports: ImportEntry[] },
  names: ChangeNames,
  /** Both in the order to show them. */
  { people, accounts }: { people: Person[]; accounts: Account[] },
  m: Messages,
): { key: string; title: string; groups: ChangeGroup[] }[] {
  const byKey = new Map<string, ChangeEntry[]>();
  for (const entry of entries) {
    for (const [key, changes] of Map.groupBy(entry.changes, (change) => keyOf(change, names))) {
      byKey.set(key, [...(byKey.get(key) ?? []), { ...entry, changes }]);
    }
  }
  const importsByKey = new Map<string, ImportEntry[]>();
  for (const [key, entry] of imports.flatMap(partsByKey)) {
    importsByKey.set(key, [...(importsByKey.get(key) ?? []), entry]);
  }
  const take = (key: string, group: Pick<ChangeGroup, "title" | "path" | "about">): ChangeGroup[] => {
    const found = { changes: byKey.get(key) ?? [], imports: importsByKey.get(key) ?? [] };
    byKey.delete(key);
    return found.changes.length + found.imports.length > 0 ? [{ ...group, key, ...found }] : [];
  };
  const ofAccounts = (holderId: string | null) =>
    accounts
      .filter(({ holder }) => (holder?.id ?? null) === holderId)
      .flatMap((account) => {
        const path = `/accounts/${account.id}`;
        const title = `${account.bank} · ${accountTitle(account, m)}`;
        return take(`account ${account.id}`, { title, path, about: path });
      });
  const inOrder = (some: Map<string, { name: string }>) =>
    [...some].sort(([, a], [, b]) => a.name.localeCompare(b.name, "en"));
  const sections = [
    ...people.map(({ id, name }) => ({
      key: id,
      title: name,
      groups: [...ofAccounts(id), ...take(`person ${id}`, { title: m.changes.ofPerson, about: name })],
    })),
    { key: "open", title: m.accounts.holderOpenTitle, groups: ofAccounts(null) },
    {
      key: "properties",
      title: m.properties.title,
      groups: [
        ...inOrder(names.properties).flatMap(([id, { name }]) => {
          const path = `/properties/${id}`;
          return take(`property ${id}`, { title: name, path, about: path });
        }),
        ...inOrder(names.tenancies).flatMap(([id, { name }]) => take(`tenancy ${id}`, { title: name, about: name })),
      ],
    },
  ];
  // Also what was about something that is no longer in Pica.
  const left = new Set([...byKey.values()].flat().flatMap(({ changes }) => changes));
  const rest = entries.flatMap((entry) => {
    const changes = entry.changes.filter((change) => left.has(change));
    return changes.length > 0 ? [{ ...entry, changes }] : [];
  });
  const restOfImports = importsByKey.get(REST) ?? [];
  const isRest = rest.length + restOfImports.length > 0;
  return [
    ...sections,
    {
      key: REST,
      title: m.changes.rest,
      groups: isRest ? [{ key: REST, title: null, changes: rest, imports: restOfImports }] : [],
    },
  ].filter(({ groups }) => groups.length > 0);
}
