import { expect, it } from "vitest";
import { withoutRepeats } from "./trades";

const trade = (values: object = {}) => ({
  ...{ kind: "buy" as const, day: "2026-03-02", name: "Fund", isin: "CH0000000015", units: "10" },
  ...{ amount: "1000.00", amountCurrency: "CHF", documentId: "a", reference: null as string | null },
  ...values,
});

it("counts a trade once that two documents have", () => {
  const all = [trade(), trade({ documentId: "b", day: "2026-03-04", units: "10.000", name: "FUND" })];
  expect(withoutRepeats(all)).toEqual([all[0]]);
});

it.each([
  ["in one document", {}],
  ["with other order numbers", { documentId: "b", reference: "2" }],
  ["of another month", { documentId: "b", day: "2026-04-02" }],
  ["with another amount", { documentId: "b", amount: "1000.05" }],
  ["of another security", { documentId: "b", isin: "CH0000000023" }],
])("counts two alike %s twice", (_what, values) => {
  expect(withoutRepeats([trade({ reference: "1" }), trade({ reference: "1", ...values })])).toHaveLength(2);
});

it("counts two alike twice if a second document has both", () => {
  const both = [trade(), trade()];
  expect(withoutRepeats([...both, ...both.map((each) => ({ ...each, documentId: "b" }))])).toHaveLength(2);
});
