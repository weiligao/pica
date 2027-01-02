import { describe, expect, it } from "vitest";
import { changeLine, type ChangeNames } from "./change-text";
import { inEntries, type Change, type ChangedTable } from "./changes";
import { getMessages } from "./i18n";

const change = (values: Partial<Change>): Change => ({
  ...{ table: "payee_categories", action: "changed", subject: { payee: "x" }, fields: [], before: {}, after: {} },
  ...values,
});
/** Newest first, as the database returns them. */
const noted = (...rows: [time: string, userId: string, values: Partial<Change>][]) =>
  rows.map(([time, userId, values], i) => ({
    ...{ id: rows.length - i, at: new Date("2026-12-30T08:00:00Z"), time, userId },
    ...change(values),
  }));

describe("entries", () => {
  it("keep together what one person changed at once, in the order it happened", () => {
    const entries = inEntries(
      noted(
        ["2", "anna", { subject: { payee: "c" } }],
        ["1", "beat", { subject: { payee: "b" } }],
        ["1", "beat", { subject: { payee: "a" } }],
        ["1", "anna", { subject: { payee: "a" } }],
      ),
    );
    expect(
      entries.map(({ id, userId, changes }) => [id, userId, ...changes.map(({ subject }) => subject.payee)]),
    ).toEqual([
      [4, "anna", "c"],
      [3, "beat", "a", "b"],
      [1, "anna", "a"],
    ]);
  });

  it("show a row that was deleted and added again as changed, and one that came and went not at all", () => {
    const subject = { property_id: "p", day: "2026-01-01" };
    const again = noted(
      ["1", "anna", { table: "property_values", action: "added", subject }],
      ["1", "anna", { table: "property_values", action: "removed", subject: { day: "2026-01-01", property_id: "p" } }],
    );
    expect(inEntries(again)).toMatchObject([{ changes: [{ action: "changed" }] }]);
    expect(inEntries(noted(["1", "anna", { action: "removed" }], ["1", "anna", { action: "added" }]))).toEqual([]);
  });

  it("show two changes of a row as one, from the first value to the last", () => {
    const entries = inEntries(
      noted(
        ["1", "anna", { fields: ["category"], before: { category: "b" }, after: { category: "c" } }],
        ["1", "anna", { fields: ["category"], before: { category: "a" }, after: { category: "b" } }],
      ),
    );
    expect(entries[0]?.changes).toMatchObject([{ before: { category: "a" }, after: { category: "c" } }]);
  });
});

describe("the text of a change", () => {
  const names: ChangeNames = {
    users: new Map([["anna", { name: "Anna" }]]),
    accounts: new Map([["a", { name: null, type: "savings", lastDigits: "1234", currency: "CHF" }]]),
    banks: new Map(),
    payments: new Map(),
    payees: new Map([["muster ag", { name: "Muster AG" }]]),
    securities: new Map(),
    documents: new Map([["d", { name: "a.pdf" }]]),
    properties: new Map([["p", { name: "Flat" }]]),
    tenancies: new Map(),
  };
  const line = (values: Partial<Change>) => changeLine(change(values), names, getMessages("en"));

  it("has each value with the one before, by the names people know", () => {
    expect(
      line({
        ...{ table: "accounts", subject: { id: "a" }, fields: ["name", "holder_id"] },
        ...{ before: { name: null, holder_id: null }, after: { name: "Trip", holder_id: "anna" } },
      }),
    ).toEqual({
      title: "Account: Changed",
      object: { name: "Savings account ·· 1234", path: "/accounts/a", time: null },
      details: ["Name: Trip (before: None)", "Owner: Anna (before: Not chosen yet)"],
    });
  });

  it("has amounts in the account's currency, and what was removed", () => {
    const subject = { id: "x", account_id: "a" };
    const before = { side: "below", amount: "2000.00", seen_day: null };
    const { title, details } = line({ table: "balance_alerts", action: "removed", subject, before });
    expect(title).toBe("Balance alert: Removed");
    expect(details).toEqual(["When: Less than the amount", "Amount: CHF 2'000.00"]);
  });

  it("only says what was changed where the values aren't kept", () => {
    expect(line({ table: "properties", subject: { id: "p" }, fields: ["name", "address"] })).toMatchObject({
      object: { name: "Flat", path: "/properties/p" },
      details: ["Changed: Name and Address"],
    });
  });

  it("says what somebody decided, and not that it was changed", () => {
    const subject = { document_id: "d", account_id: null, kind: "unproven" };
    const answer = { before: { answer: null }, after: { answer: "figures_wrong" }, fields: ["answer"] };
    expect(line({ table: "flags", subject, ...answer })).toMatchObject({
      ...{
        title: "Question about an import",
        object: { name: "a.pdf", path: "/documents/d" },
        details: ["The figures are wrong"],
      },
    });
  });

  it("shows a rule's usual limit before it was changed, and after it was reset", () => {
    const limit = { table: "suspicion_limits", subject: { name: "unknown_from" } } as const;
    expect(line({ ...limit, action: "added", after: { value: "800" } })).toMatchObject({
      ...{ title: "Rule for alerts: Changed", details: ["Value: 800 (before: 500)"] },
    });
    expect(line({ ...limit, action: "removed", before: { value: "800" } }).details).toEqual([
      "Value: 500 (before: 800)",
    ]);
  });

  it("shows keys that Pica no longer knows as they are", () => {
    const unknown = { subject: { name: "old_limit" }, after: { value: "5" } };
    expect(line({ table: "suspicion_limits", action: "added", ...unknown })).toMatchObject({
      ...{ title: "Rule for alerts: Added", object: { name: "old_limit" }, details: ["Value: 5"] },
    });
    const document = { document_id: "d" };
    expect(line({ table: "flags", subject: document, after: { answer: "old_answer" } }).details).toEqual([
      "old_answer",
    ]);
    expect(line({ table: "old_table" as ChangedTable, action: "added" }).title).toBe("old_table: Added");
  });

  it("names both sides of what belongs together, and a payee as on the statement", () => {
    const subject = { property_id: "p", account_id: "a" };
    expect(line({ table: "mortgage_properties", action: "added", subject })).toMatchObject({
      ...{ title: "Mortgage of a property: Added", object: { name: "Flat" } },
      details: ["Account: Savings account ·· 1234"],
    });
    expect(line({ subject: { payee: "muster ag" } }).object?.name).toBe("Muster AG");
  });

  it("works for what is no longer in Pica", () => {
    for (const subject of [{ payment_id: "gone" }, { tenancy_id: "gone" }, { property_id: "gone" }]) {
      expect(line({ table: "payment_categories", subject }).object).toMatchObject({ name: "No longer in Pica" });
    }
    expect(line({ table: "retirement_plans", subject: { user_id: "gone" } }).object?.name).toBe(
      "Somebody who no longer has access",
    );
  });

  it("has the days it is about", () => {
    const time = (subject: Change["subject"]) => line({ table: "absences", subject }).object?.time;
    expect(time({ account_id: "a", first_day: "2026-01-01", last_day: null })).toBe("from 1 January 2026");
    expect(time({ account_id: "a", first_day: "2026-01-01", last_day: "2026-01-31" })).toContain("31 January 2026");
    expect(time({ property_id: "p", year: "2025" })).toBe("2025");
  });
});
