import { describe, expect, it } from "vitest";
import {
  deadlinesFrom,
  fixedRateEnd,
  inGroups,
  termsThatCount,
  type DeadlineAccount,
  type Known,
  suggestedEnd,
} from "./deadlines";

const TODAY = "2027-01-15";

describe("termsThatCount", () => {
  const printed = (lastDay: string) => ({ statementId: lastDay, rate: "1.5", lastDay });
  const typed = (lastDay: string) => ({ rate: null, lastDay });
  it.each([
    ["nothing", null, [], null],
    ["the statement that goes on longest", null, ["2027-03-31", "2027-09-30", "2026-03-31"], "2027-09-30"],
    ["what was typed in, also against a later statement", "2027-02-28", ["2027-09-30"], "2027-02-28"],
    ["what was typed in on its last day", TODAY, ["2027-09-30"], TODAY],
    ["the statement once what was typed in is over", "2026-12-31", ["2027-09-30"], "2027-09-30"],
    ["what was typed in if no statement goes on longer", "2026-12-31", ["2026-06-30"], "2026-12-31"],
  ])("is %s", (_what, own, statements, expected) => {
    expect(termsThatCount(own ? typed(own) : null, statements.map(printed), TODAY)?.lastDay ?? null).toBe(expected);
  });
});

describe("fixedRateEnd", () => {
  const says = (statementId: string, fixedUntil: string | null, rateKind: "fixed" | "saron" | null = null) => ({
    ...{ statementId, fixedUntil, rateKind },
  });
  it("is what the latest document that says something says", () => {
    const earlier = says("a", "2030-03-31", "fixed");
    expect(fixedRateEnd([says("b", null, "fixed"), earlier], [])).toEqual({ day: "2030-03-31", statementId: "a" });
    expect(fixedRateEnd([says("b", null, "saron"), earlier], [])).toBeNull();
  });

  it("is the end of a plan that includes interest if no document says it", () => {
    const plans = [
      { rate: "1.25", lastDay: "2031-06-30" },
      { rate: null, lastDay: "2035-06-30" },
    ];
    expect(fixedRateEnd([says("b", null)], plans)).toEqual({ day: "2031-06-30", statementId: null });
    expect(fixedRateEnd([], [])).toBeNull();
  });
});

describe("deadlinesFrom", () => {
  const anna = { id: "anna", name: "Anna" };
  const account = (id: string, type: string, values: Partial<DeadlineAccount> = {}): DeadlineAccount => ({
    ...{ id, type, currency: "CHF", balance: "-1000.00", holder: anna },
    ...values,
  });
  const nothing: Known = { deposit: null, fixedRate: null, repayments: [], extras: [] };
  const on = (accounts: DeadlineAccount[], known: Record<string, Partial<Known>> = {}, isRetired = false) =>
    deadlinesFrom(
      accounts,
      new Map(Object.entries(known).map(([id, each]) => [id, { ...nothing, ...each }])),
      TODAY,
      () => isRetired,
    );
  const short = (found: ReturnType<typeof on>) => found.map(({ kind, day, amount }) => [kind, day, amount]);

  it("has the next planned repayment and every single one, and nothing that is over", () => {
    const repaid = (day: string, cents: number) => ({ day, repaid: BigInt(cents), debt: BigInt(1) });
    const repayments = [
      ...[repaid("2026-12-31", 500), repaid("2027-02-28", 2000), repaid("2027-03-31", 500)],
      ...[repaid("2027-06-30", 500), repaid("2027-09-15", 3000)],
    ];
    const extras = [
      { day: "2027-02-28", amount: "20" },
      { day: "2027-09-15", amount: "30" },
    ];
    const fixedRate = { day: "2026-12-31", statementId: "a" };
    expect(short(on([account("m", "mortgage")], { m: { repayments, extras, fixedRate } }))).toEqual([
      ["repayment", "2027-02-28", "20.00"],
      ["planned", "2027-03-31", "5.00"],
      ["repayment", "2027-09-15", "30.00"],
    ]);
  });

  it("leaves out what nothing is left of", () => {
    const deposit = { rate: null, lastDay: TODAY, statementId: null };
    const fixedRate = { day: "2027-06-30", statementId: "a" };
    const known = { d: { deposit }, m: { fixedRate } };
    const both = (balance: string | null) => [
      account("m", "mortgage", { balance }),
      account("d", "time_deposit", { balance }),
    ];
    expect(short(on(both("1.00"), known))).toEqual([
      ["time_deposit", TODAY, "1.00"],
      ["fixed_rate", "2027-06-30", null],
    ]);
    expect(on(both("0.00"), known)).toEqual([]);
    expect(on(both(null), known)).toEqual([]);
  });

  it("has the last day for a Säule 3a once per person who can still pay in", () => {
    const beat = { id: "beat", name: "Beat" };
    const all = [
      ...[account("a", "pension"), account("b", "pension"), account("c", "pension", { holder: beat })],
      ...[account("d", "pension", { currency: "EUR", holder: { id: "cora", name: "Cora" } })],
      account("e", "pension", { holder: null }),
    ];
    const found = on(all);
    expect(found.map(({ account: of }) => of.holder?.id)).toEqual(["anna", "beat"]);
    expect(new Set(found.map(({ day }) => day))).toEqual(new Set(["2027-12-31"]));
    expect(on(all, {}, true)).toEqual([]);
  });

  it("is grouped by how soon something has to be done", () => {
    const fixedRate = (day: string) => ({ fixedRate: { day, statementId: null } });
    const deposit = (lastDay: string) => ({ deposit: { rate: null, lastDay, statementId: null } });
    const known = {
      ...{ near: fixedRate("2028-01-15"), far: fixedRate("2028-01-16") },
      ...{ soon: deposit("2027-04-15"), later: deposit("2027-04-16") },
    };
    const groups = inGroups(
      on(
        Object.keys(known).map((id) => account(id, "loan")),
        known,
      ),
      TODAY,
    );
    expect(groups.soon.map(({ account: { id } }) => id)).toEqual(["soon", "near"]);
    expect(groups.later.map(({ account: { id } }) => id)).toEqual(["later", "far"]);
  });
});

describe("the suggested end of a time deposit", () => {
  const end = (text: string, day = "2026-03-05") => suggestedEnd("4711", [{ day, text }])?.lastDay;

  it("follows from the day it was opened and the term", () => {
    expect(end("Kto. …4711 Neuanlage Festgeld 9 Monate")).toBe("2026-12-05");
    expect(end("Festgeld 1 Monat, Konto 4711")).toBe("2026-04-05");
    expect(end("Time deposit …4711, 2 years")).toBe("2028-03-05");
    expect(end("…4711 Festgeld 6 Monate", "2026-08-31")).toBe("2027-02-28");
  });

  it("needs the deposit's number and a term", () => {
    for (const text of [
      "…4712 Festgeld 9 Monate",
      "147110 Festgeld 9 Monate",
      "…4711 Festgeld",
      "…4711 2.9 Monate",
    ]) {
      expect(end(text)).toBeUndefined();
    }
    expect(suggestedEnd("", [{ day: "2026-03-05", text: "Festgeld 9 Monate" }])).toBeNull();
  });

  it("is the one of the latest payment", () => {
    const [first, second] = [
      { day: "2025-03-05", text: "…4711 12 Monate" },
      { day: "2026-03-05", text: "…4711 6 Monate" },
    ];
    expect(suggestedEnd("4711", [second, first])).toEqual({ lastDay: "2026-09-05", payment: second });
  });
});
