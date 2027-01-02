import { describe, expect, it } from "vitest";
import type { FlagKind } from "@/lib/import/document";
import { byPerson, joined, questionGroups, unconfirmed } from "./questions";

const anna = { id: "a", name: "Anna" };
const beat = { id: "b", name: "Beat" };
const members = [anna, beat];
const accounts = [
  { id: "open", holder: null },
  { id: "anna", holder: anna },
  { id: "beat", holder: beat },
];
const question = (id: string, kind: FlagKind, account: string, printedName: string | null = null) => ({
  id,
  kind,
  account: { id: account },
  printedName,
});

describe("questionGroups", () => {
  it("puts what may make a balance wrong first, and leaves out topics without a question", () => {
    const kinds: FlagKind[] = ["new_account", "gap_before", "new_number", "unexpected_debt", "converted"];
    const groups = questionGroups(
      kinds.map((kind) => question(kind, kind, "anna")),
      accounts,
      members,
      "a",
    );
    expect(
      groups.map(({ topic, people }) => [topic, people.flatMap((person) => person.questions.map((q) => q.id))]),
    ).toEqual([
      ["unusual", ["unexpected_debt"]],
      ["numbers", ["new_number"]],
      ["unproven", ["gap_before", "converted"]],
      ["owners", ["new_account"]],
    ]);
    expect(questionGroups([], accounts, members, "a")).toEqual([]);
  });

  it("puts new accounts of probably the same person together, and leaves the others to be asked one by one", () => {
    const [owners] = questionGroups(
      [
        question("1", "new_account", "open", "Muster Beat"),
        question("2", "new_account", "open"),
        question("3", "new_account", "open", "Anna Muster"),
        question("4", "new_account", "open", "Beat Muster"),
        question("5", "new_account", "open", "Anna und Beat Muster"),
      ],
      accounts,
      members,
      "a",
    );
    const ids = (questions: { id: string }[] = []) => questions.map(({ id }) => id);
    expect(owners?.likely.map(({ holder, questions }) => [holder, ids(questions)])).toEqual([[beat, ["1", "4"]]]);
    expect(owners?.people).toHaveLength(1);
    expect(owners?.people[0]?.holder).toBeUndefined();
    expect(ids(owners?.people[0]?.questions)).toEqual(["3", "2", "5"]);
  });
});

describe("joined", () => {
  it("makes one question of those about the figures of one document, the most important first", () => {
    const of = (document: string, kind: FlagKind) => ({ kind, document: { id: document } });
    const all = joined([of("one", "new_account"), of("one", "unproven"), of("two", "unproven"), of("one", "unusual")]);
    expect(all.map(({ document, kind, also }) => [document.id, kind, also.map((other) => other.kind)])).toEqual([
      ["one", "new_account", []],
      ["two", "unproven", []],
      ["one", "unusual", ["unproven"]],
    ]);
  });
});

describe("byPerson", () => {
  it("starts with the viewer's own and ends with accounts whose holder is open", () => {
    const questions = ["open", "anna", "beat", "beat"].map((account, i) => question(String(i), "unusual", account));
    const people = byPerson(questions, accounts, "b").map((person) => [
      person.holder,
      person.questions.map((q) => q.id),
    ]);
    expect(people).toEqual([
      [beat, ["2", "3"]],
      [anna, ["1"]],
      [null, ["0"]],
    ]);
  });
});

describe("unconfirmed", () => {
  const latest = [{ id: "anna", balanceDay: "2026-11-30" }];
  it.each<[string, FlagKind, string, string, number]>([
    ["a question about the latest balance", "unproven", "anna", "2026-11-30", 1],
    ["one about an earlier balance", "gap_before", "anna", "2026-10-31", 0],
    ["a new number, whenever it came", "new_number", "anna", "2026-10-31", 1],
    ["whose the account is", "new_account", "anna", "2026-11-30", 0],
    ["another account", "unproven", "beat", "2026-11-30", 0],
  ])("with %s", (_, kind, account, lastDay, count) => {
    expect(unconfirmed(latest, [{ ...question("q", kind, account), lastDay, also: [] }])).toHaveLength(count);
  });

  it("counts an account whose question is joined to another account's of the same file", () => {
    const own = { ...question("q", "unproven", "anna"), lastDay: "2026-11-30" };
    const other = { ...question("r", "unusual", "beat"), lastDay: "2026-11-30" };
    expect(unconfirmed(latest, [{ ...other, also: [own] }])).toEqual(latest);
  });
});
