/** The change history by what the changes are about: each person's accounts, the properties, and the rest. */
import { accountDigits, accountName } from "./account-text";
import type { AccountType } from "./accounts";
import type { ChangeNames } from "./change-text";
import type { Change, ChangeEntry } from "./changes";
import type { Messages } from "./i18n";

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
  entries: ChangeEntry[];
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

/** Sections with their groups, in the order of the accounts' page. Changes stay newest first, and empty groups out. */
export function inGroups(
  entries: ChangeEntry[],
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
  const take = (key: string, group: Omit<ChangeGroup, "key" | "entries">): ChangeGroup[] => {
    const found = byKey.get(key);
    byKey.delete(key);
    return found ? [{ ...group, key, entries: found }] : [];
  };
  const ofAccounts = (holderId: string | null) =>
    accounts
      .filter(({ holder }) => (holder?.id ?? null) === holderId)
      .flatMap((account) => {
        const path = `/accounts/${account.id}`;
        const title = `${account.bank} · ${accountName(account, m)} ${accountDigits(account)}`.trim();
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
  return [
    ...sections,
    { key: REST, title: m.changes.rest, groups: rest.length > 0 ? [{ key: REST, title: null, entries: rest }] : [] },
  ].filter(({ groups }) => groups.length > 0);
}
