/** What the change history says about a change, in somebody's language. */
import { accountDigits, accountName } from "./account-text";
import type { AccountType } from "./accounts";
import type { Change, ChangedTable, Values } from "./changes";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "./i18n";
import { paymentPath } from "./payment-link";
import { isLimitName, LIMITS } from "./suspicious";

interface Named {
  name: string;
}

/** What changes are about, by ID, as it is called now. What is no longer in Pica is missing. */
export interface ChangeNames {
  users: Map<string, Named>;
  accounts: Map<string, { name: string | null; type: AccountType; lastDigits: string; currency: string }>;
  banks: Map<string, Named>;
  payments: Map<
    string,
    {
      text: string;
      payee: string | null;
      day: string;
      amount: string;
      currency: string;
      accountId: string;
      statementId: string;
    }
  >;
  /** By the payee in lower case, as choices are stored. */
  payees: Map<string, Named>;
  /** By ISIN. */
  securities: Map<string, Named>;
  documents: Map<string, Named>;
  properties: Map<string, Named>;
  tenancies: Map<string, Named>;
}

interface Object {
  name: string;
  /** To its page. */
  path?: string;
}

/** Entries stay for good, so one can have a key that Pica no longer knows, which is then shown as it is. */
const textIn = (texts: Partial<Record<string, string>>, key: string) => texts[key] ?? key;

const named = (some: Map<string, Named>, id: string, path?: string): Object | null => {
  const found = some.get(id);
  return found ? { name: found.name, path } : null;
};

const accountTitle = (account: Parameters<typeof accountName>[0] & { lastDigits: string }, m: Messages) =>
  `${accountName(account, m)} ${accountDigits(account)}`.trim();

/** What the change is about. Null if its label says it all; `gone` if it is no longer in Pica. */
function objectOf({ table, subject }: Change, names: ChangeNames, m: Messages): Object | null {
  const gone = { name: m.changes.gone };
  const account = (id: string) => {
    const found = names.accounts.get(id);
    return found ? { name: accountTitle(found, m), path: `/accounts/${id}` } : gone;
  };
  const property = (id: string) => named(names.properties, id, `/properties/${id}`) ?? gone;
  const document = (id: string) => named(names.documents, id, `/documents/${id}`) ?? gone;
  const { id, account_id, payment_id, property_id, tenancy_id, document_id, user_id, payee, isin, name } = subject;
  if (table === "suspicion_limits" && name) {
    return {
      name: isLimitName(name)
        ? fill(m.changes.value, {
            field: m.suspicionRules.rules[LIMITS[name].rule].title,
            value: m.suspicionRules.limits[name],
          })
        : name,
      path: "/check/rules",
    };
  }
  if (payment_id) {
    const payment = names.payments.get(payment_id);
    return payment
      ? {
          name: `${payment.payee ?? payment.text}, ${formatDay(payment.day, m)}, ${payment.currency} ${formatAmount(payment.amount, m)}`,
          path: paymentPath(payment.accountId, payment.statementId, payment_id),
        }
      : gone;
  }
  if (id) {
    const own: Partial<Record<ChangedTable, () => Object>> = {
      accounts: () => account(id),
      banks: () => named(names.banks, id) ?? gone,
      documents: () => document(id),
      properties: () => property(id),
      tenancies: () => named(names.tenancies, id) ?? gone,
    };
    const found = own[table]?.();
    if (found) {
      return found;
    }
  }
  if (tenancy_id) {
    return named(names.tenancies, tenancy_id) ?? gone;
  }
  if (document_id && !property_id) {
    return document(document_id);
  }
  if (property_id) {
    return property(property_id);
  }
  if (account_id) {
    return account(account_id);
  }
  if (user_id) {
    return named(names.users, user_id) ?? { name: m.changes.formerMember };
  }
  if (isin) {
    return named(names.securities, isin) ?? { name: isin };
  }
  return payee ? (named(names.payees, payee) ?? { name: payee }) : null;
}

/** The other thing a change joins it with, such as the mortgage of a property. */
function alsoOf({ table, subject }: Change, names: ChangeNames, m: Messages): string | null {
  const { account_id, property_id, document_id } = subject;
  const { gone, tables, value } = m.changes;
  if (table === "mortgage_properties" && account_id) {
    const found = names.accounts.get(account_id);
    return fill(value, { field: tables.accounts, value: found ? accountTitle(found, m) : gone });
  }
  if (table === "property_documents" && document_id) {
    return fill(value, { field: tables.documents, value: names.documents.get(document_id)?.name ?? gone });
  }
  if (table === "payment_properties") {
    const name = property_id ? (names.properties.get(property_id)?.name ?? gone) : m.changes.none;
    return fill(value, { field: tables.properties, value: name });
  }
  return null;
}

/** Only limits that aren't the usual ones have a row, so adding or removing one changes it from or to the usual one. */
function withUsualLimit(change: Change): Change {
  const { table, action, subject, before, after } = change;
  if (table !== "suspicion_limits" || action === "changed" || !subject.name || !isLimitName(subject.name)) {
    return change;
  }
  const usual = { value: String(LIMITS[subject.name].usual) };
  return {
    ...change,
    action: "changed",
    ...(action === "added" ? { before: usual, after } : { before, after: usual }),
  };
}

/** The day or year that tells it apart, such as of a property's value. */
function timeOf({ first_day, last_day, day, year }: Values, m: Messages): string | null {
  if (first_day && last_day) {
    return formatPeriod({ firstDay: first_day, lastDay: last_day }, m);
  }
  if (first_day) {
    return fill(m.changes.from, { day: formatDay(first_day, m) });
  }
  return day ? formatDay(day, m) : (year ?? null);
}

/** Null for a column without a text of its own: an amount, a day or a number. */
function valueText(table: ChangedTable, field: string, value: string, names: ChangeNames, m: Messages): string | null {
  switch (field) {
    case "holder_id":
      return names.users.get(value)?.name ?? m.changes.formerMember;
    case "type":
      return textIn(m.accountTypes, value);
    case "takes_capital":
      return value === "true" ? m.forecast.payout.capital : m.forecast.payout.pension;
    case "category":
      return textIn(m.categories, value);
    case "class":
      return textIn(m.holdings.classes, value);
    case "is_repaid":
      return value === "true" ? m.companyExpenses.repaid : m.companyExpenses.allOpen;
    case "answer":
      return textIn(m.changes.answers, value);
    case "status":
      return textIn(m.importEvents, value);
    case "side":
      return textIn(m.balanceAlerts.sides, value);
    case "every":
      return textIn(m.amortization.intervals, value);
    case "name":
    case "website":
      return value;
    case "rate":
      return `${value}%`;
    default:
      return table === "forecast_assumptions" ? `${value}%` : null;
  }
}

interface ChangeLine {
  /** What was changed and how, such as "Account: Changed". */
  title: string;
  object: (Object & { time: string | null }) | null;
  /** Each value, with the one before, or only the names of what was changed. */
  details: string[];
}

/** Their only value is what somebody decided, so "changed" would say nothing. */
const DECISIONS = new Set<ChangedTable>(["flags", "documents", "payment_checks"]);

/** All there is to say about a change. */
export function changeLine(noted: Change, names: ChangeNames, m: Messages): ChangeLine {
  const change = withUsualLimit(noted);
  const { table, action, subject, fields, before, after } = change;
  const texts = m.changes;
  const object = objectOf(change, names, m);
  const currency = names.accounts.get(subject.account_id ?? "")?.currency;
  const shown = (field: string, value: string | null | undefined) => {
    if (value === null || value === undefined) {
      return field === "holder_id" ? m.accounts.holderOpen : texts.none;
    }
    const text = valueText(table, field, value, names, m);
    if (text !== null) {
      return text;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return formatDay(value, m);
    }
    return field === "amount" ? `${currency ?? ""} ${formatAmount(value, m)}`.trim() : value;
  };
  const label = (field: string) => textIn(texts.fields, field);
  const values = action === "removed" ? before : after;
  const known = Object.keys(texts.fields).filter((field) =>
    action === "changed" ? field in after || field in before : (values[field] ?? null) !== null,
  );
  const withValues = known
    .filter((field) => action !== "changed" || after[field] !== before[field])
    .map((field) => {
      const now = shown(field, values[field]);
      if (DECISIONS.has(table)) {
        return now;
      }
      return fill(action === "changed" ? texts.valueBefore : texts.value, {
        field: label(field),
        value: now,
        before: shown(field, before[field]),
      });
    });
  const without = [...new Set(fields.filter((field) => !(field in after)).map(label))];
  const listed = new Intl.ListFormat(m.intlLocale, { type: "conjunction" }).format(without);
  const also = alsoOf(change, names, m);
  return {
    title: DECISIONS.has(table)
      ? textIn(texts.tables, table)
      : fill(texts.value, { field: textIn(texts.tables, table), value: texts.actions[action] }),
    object: object && { ...object, time: timeOf(subject, m) },
    details: [
      ...(also ? [also] : []),
      ...withValues,
      ...(without.length > 0 ? [fill(texts.only, { fields: listed })] : []),
    ],
  };
}
