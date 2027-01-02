import { describe, expect, it } from "vitest";
import { getMessages } from "./i18n";
import { importLines } from "./import-log-text";
import { stateOf, summaryOf, type ImportEntry, type ImportPart, type Question } from "./import-log";

const part: ImportPart = { accountId: "a", statementId: "s", kind: "movements", count: 143, categories: 0, classes: 0 };
const question: Question = { kind: "new_account", accountId: "a", answer: "holder_chosen", userId: "anna" };
const document: ImportEntry["document"] = { id: "d", name: "x.pdf", status: "filed", reason: null, kind: null };
const entry = (values: Partial<ImportEntry> = {}): ImportEntry => ({
  ...{ id: 1, at: new Date("2026-12-30T08:00:00Z"), event: "filed", isLatest: true },
  ...{ document, parts: [part], questions: [] },
  ...values,
});
const names = {
  users: new Map([["anna", { name: "Anna" }]]),
  accounts: new Map([["a", { name: "Household", type: "everyday" as const, lastDigits: "1234" }]]),
};
const lines = (values: Partial<ImportEntry>) => importLines(entry(values), names, getMessages("en"));

describe("the state of a document", () => {
  const open = { ...question, answer: null };
  it.each<[string, Partial<ImportEntry>]>([
    ["proven", {}],
    ["open", { questions: [question, open] }],
    ["confirmed", { questions: [question] }],
    ["filed", { parts: [] }],
    ["pending", { event: "pending", document: { ...document, status: "pending" }, parts: [] }],
    ["closed", { event: "pending", document: { ...document, status: "closed" }, parts: [] }],
    ["undone", { document: { ...document, status: "undone" }, questions: [open] }],
    ["earlier", { event: "pending", isLatest: false }],
    ["duplicate", { event: "duplicate" }],
    ["renamed", { event: "renamed" }],
  ])("is %s", (state, values) => {
    expect(stateOf(entry(values))).toBe(state);
  });
});

it("counts documents by state, and keeps those that need somebody apart", () => {
  const waiting = entry({ id: 2, event: "pending", document: { ...document, status: "pending" } });
  const asked = entry({ id: 3, questions: [{ ...question, answer: null }] });
  const { counts, urgent, others } = summaryOf([entry(), asked, entry({ id: 4 }), waiting]);
  expect(counts).toEqual([
    { state: "pending", count: 1 },
    { state: "open", count: 1 },
    { state: "proven", count: 2 },
  ]);
  expect(urgent.map(({ id }) => id)).toEqual([2, 3]);
  expect(others.map(({ id }) => id)).toEqual([1, 4]);
});

describe("what is said about a document", () => {
  it("is what was proven, assumed and confirmed, with who did that", () => {
    expect(lines({ parts: [{ ...part, categories: 37 }], questions: [question] })).toEqual([
      { text: "Proven: The payments (143) add up to the closing balance" },
      { text: "Assumed by Claude: Category (payments: 37)", path: "/accounts/a/s" },
      { text: "New account: Owner chosen (Anna)" },
    ]);
  });

  it("doesn't call proven what somebody was asked about, or a value, which nothing proves", () => {
    const asked = { ...question, kind: "unproven", answer: null } as const;
    expect(lines({ questions: [asked] })).toEqual([{ text: "Figures that aren't proven: Still open", path: "/check" }]);
    expect(lines({ parts: [{ ...part, kind: "value" }] })).toEqual([]);
  });

  it("says it in words if a statement has no payments", () => {
    expect(lines({ parts: [{ ...part, count: 0 }] })).toEqual([
      { text: "Proven: Without payments, the balance stayed the same" },
    ]);
  });

  it("names nobody where it isn't known, and not who no longer has access", () => {
    const texts = (userId: string | null) => lines({ questions: [{ ...question, userId }] }).map(({ text }) => text);
    expect(texts(null)).toContain("New account: Owner chosen");
    expect(texts("gone")).toContain("New account: Owner chosen (Somebody who no longer has access)");
  });

  it("is said for each account of a document, with its own questions", () => {
    const parts = [part, { ...part, accountId: "b", statementId: "t", count: 2 }];
    expect(lines({ parts, questions: [{ ...question, accountId: "b" }] }).map(({ text }) => text)).toEqual([
      "Household ·· 1234",
      "Proven: The payments (143) add up to the closing balance",
      "No longer in Pica",
      "Proven: The payments (2) add up to the closing balance",
      "New account: Owner chosen (Anna)",
    ]);
  });

  it("is what Claude took a document without figures for, and nothing once it was undone", () => {
    expect(lines({ parts: [], document: { ...document, kind: "invoice" } })).toEqual([
      { text: "Assumed by Claude: Invoice" },
    ]);
    expect(lines({ document: { ...document, status: "undone" }, questions: [question] })).toEqual([]);
  });
});
