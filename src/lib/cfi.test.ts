import { expect, it } from "vitest";
import { classOfCfi } from "./cfi";

it.each([
  ["CEOGES", "shares"],
  ["CEOIBS", "bonds"],
  ["CEOICU", "commodities"],
  ["CEOGLS", "mixed"],
  ["CIOIRU", "real_estate"],
  ["CBCIXS", "real_estate"],
  ["ESVUFR", "shares"],
  ["DBFTFB", "bonds"],
  // Another fund, a certificate, a fund of funds, a structured bond, an option.
  ["CECGMS", null],
  ["EYAYFT", null],
  ["CFOGES", null],
  ["DSVTFB", null],
  ["OCASPS", null],
])("reads %s as %s", (cfi, kind) => {
  expect(classOfCfi(cfi)).toBe(kind);
});
