import { expect, it } from "vitest";
import { inGroups } from "./change-groups";
import type { ChangeNames } from "./change-text";
import type { Change, ChangeEntry } from "./changes";
import { getMessages } from "./i18n";
import type { ImportEntry } from "./import-log";

const anna = { id: "anna", name: "Anna" };
const beat = { id: "beat", name: "Beat" };
const account = { name: null, type: "savings", lastDigits: "1234", bank: "Musterbank", holder: beat } as const;
const accounts = [
  { ...account, id: "a" },
  { ...account, id: "b", name: "Holidays", holder: null },
];
const names: ChangeNames = {
  ...{ users: new Map(), accounts: new Map(), banks: new Map(), payees: new Map(), securities: new Map() },
  payments: new Map([
    [
      "pay",
      {
        ...{ text: "Rent", payee: null, day: "2026-12-01", amount: "1.00" },
        ...{ currency: "CHF", accountId: "a", statementId: "s" },
      },
    ],
  ]),
  documents: new Map(),
  properties: new Map([["p", { name: "Flat" }]]),
  tenancies: new Map([["t", { name: "Muster" }]]),
};
const change = (table: Change["table"], subject: Change["subject"]): Change => ({
  ...{ table, subject, action: "changed", fields: [], before: {}, after: {} },
});
const entry = (id: number, ...changes: Change[]): ChangeEntry => ({
  ...{ id, changes, userId: "anna", at: new Date("2026-12-30T08:00:00Z") },
});
const grouped = (...changes: ChangeEntry[]) =>
  inGroups({ changes, imports: [] }, names, { people: [anna, beat], accounts }, getMessages("en")).map(
    ({ title, groups }) => [
      title,
      ...groups.map((group) => [
        group.title,
        ...group.changes.map(({ id, changes }) => `${id}: ${changes.map(({ table }) => table).join(", ")}`),
      ]),
    ],
  );

it("sorts changes by person and account, properties and the rest, and takes apart what was changed at once", () => {
  expect(
    grouped(
      entry(5, change("accounts", { id: "a" }), change("banks", { id: "x" })),
      entry(4, change("rents", { tenancy_id: "t", property_id: "p" }), change("deposits", { tenancy_id: "t" })),
      entry(3, change("payment_properties", { payment_id: "pay", property_id: "p" })),
      entry(2, change("retirement_plans", { user_id: "anna" }), change("absences", { account_id: "b" })),
      entry(1, change("mortgage_properties", { account_id: "a", property_id: "p" })),
    ),
  ).toEqual([
    ["Anna", ["Personal details", "2: retirement_plans"]],
    ["Beat", ["Musterbank · Savings account ·· 1234", "5: accounts", "3: payment_properties"]],
    ["Owner not chosen yet", ["Musterbank · Holidays ·· 1234", "2: absences"]],
    ["Properties", ["Flat", "4: rents", "1: mortgage_properties"], ["Muster", "4: deposits"]],
    ["Everything else", [null, "5: banks"]],
  ]);
});

it("puts what was about something no longer in Pica with the rest, newest first", () => {
  expect(
    grouped(
      entry(4, change("accounts", { id: "gone" })),
      entry(3, change("payment_checks", { payment_id: "gone" })),
      entry(2, change("payee_categories", { payee: "x" })),
      entry(1, change("tax_residencies", { user_id: "former" }), change("properties", { id: "gone" })),
    ),
  ).toEqual([
    [
      "Everything else",
      [null, "4: accounts", "3: payment_checks", "2: payee_categories", "1: tax_residencies, properties"],
    ],
  ]);
  expect(grouped()).toEqual([]);
});

it("puts each account's part of an import with its account, and a file that waits with the rest", () => {
  const part = { statementId: "s", kind: "movements", count: 1, categories: 0, classes: 0 } as const;
  const document = { id: "d", name: "x.pdf", status: "filed", reason: null, kind: null } as const;
  const imported = { at: new Date("2026-12-30T08:00:00Z"), event: "filed", document, isLatest: true } as const;
  const parts = [
    { ...part, accountId: "a" },
    { ...part, accountId: "b" },
  ];
  const question = { kind: "new_account", accountId: "b", answer: null, userId: null } as const;
  const imports: ImportEntry[] = [
    { ...imported, id: 2, parts: [], questions: [] },
    { ...imported, id: 1, parts, questions: [question] },
  ];
  const sections = inGroups({ changes: [], imports }, names, { people: [anna, beat], accounts }, getMessages("en"));
  expect(
    sections.map(({ title, groups }) => [
      title,
      ...groups.flatMap((group) =>
        group.imports.map((entry) => [
          entry.id,
          ...entry.parts.map(({ accountId }) => accountId),
          entry.questions.length,
        ]),
      ),
    ]),
  ).toEqual([
    ["Beat", [1, "a", 0]],
    ["Owner not chosen yet", [1, "b", 1]],
    ["Everything else", [2, 0]],
  ]);
});
