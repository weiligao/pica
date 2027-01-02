/** The change history: what people changed in Pica, as the database notes it (`change_log`). */

/** The tables people change by hand, each with a trigger. What an import adds is in the import log instead. */
export const CHANGED_TABLES = [
  "accounts",
  "banks",
  "absences",
  "flags",
  "documents",
  "payee_categories",
  "payment_categories",
  "holding_classes",
  "company_expenses",
  "payment_checks",
  "suspicion_limits",
  "balance_alerts",
  "amortization_plans",
  "extra_repayments",
  "time_deposit_terms",
  "properties",
  "property_shares",
  "property_values",
  "property_years",
  "property_documents",
  "mortgage_properties",
  "borrower_people",
  "payee_properties",
  "payment_properties",
  "contacts",
  "tenancies",
  "rents",
  "deposits",
  "retirement_plans",
  "forecast_assumptions",
  "tax_residencies",
  "pdf_passwords",
  "import_folders",
] as const;
export type ChangedTable = (typeof CHANGED_TABLES)[number];

export type ChangeAction = "added" | "changed" | "removed";
/** By column, as text, so that no digit of an amount gets lost. */
export type Values = Partial<Record<string, string | null>>;

export interface Change {
  table: ChangedTable;
  action: ChangeAction;
  subject: Values;
  /** The columns an update changed. */
  fields: string[];
  before: Values;
  after: Values;
}

/** All that one person changed at once. */
export interface ChangeEntry {
  /** Of its newest row. */
  id: number;
  at: Date;
  userId: string;
  changes: Change[];
}

/** Two changes of the same row, one after the other, as one. Null if the row was only there in between. */
function asOne(first: Change, next: Change): Change | null {
  if (first.action === "added") {
    return next.action === "removed" ? null : { ...next, action: "added", before: {} };
  }
  if (next.action === "removed") {
    return { ...next, before: { ...next.before, ...first.before } };
  }
  return {
    ...next,
    // A form that is saved again often deletes its rows and adds them anew.
    action: "changed",
    fields: [...new Set([...first.fields, ...next.fields])],
    before: { ...next.before, ...first.before },
    after: { ...first.after, ...next.after },
  };
}

/** Rows as noted, newest first, by what was changed at once: in the same transaction, so at the same time. */
export function inEntries(rows: (Change & { id: number; at: Date; userId: string; time: string })[]): ChangeEntry[] {
  return [...Map.groupBy(rows, ({ time, userId }) => `${time} ${userId}`).values()].flatMap((some) => {
    const [newest] = some;
    const changes = new Map<string, Change>();
    for (const { table, action, subject, fields, before, after } of some.toReversed()) {
      const key = JSON.stringify([table, Object.entries(subject).sort(([a], [b]) => a.localeCompare(b))]);
      const change = { table, action, subject, fields, before, after };
      const earlier = changes.get(key);
      const merged = earlier ? asOne(earlier, change) : change;
      if (merged) {
        changes.set(key, merged);
      } else {
        changes.delete(key);
      }
    }
    return newest && changes.size > 0
      ? [{ id: newest.id, at: newest.at, userId: newest.userId, changes: [...changes.values()] }]
      : [];
  });
}
